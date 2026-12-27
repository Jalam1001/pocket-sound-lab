/* Audio decoding to float PCM. WAV is parsed directly; MP3 uses minimp3
 * (CC0). The original file bytes are kept unchanged; decoding never alters
 * them. Values are passed on as decoded: no normalisation, resampling,
 * filtering or dither is applied. */
#include "psl_internal.h"
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <math.h>

#define MINIMP3_IMPLEMENTATION
#define MINIMP3_FLOAT_OUTPUT
#define MINIMP3_NO_STDIO
/* Same scalar code path on every platform (x86, ARM, WebAssembly), so MP3
 * decoding gives bit-identical samples in all builds. */
#define MINIMP3_NO_SIMD
#include "../third_party/minimp3/minimp3_ex.h"

struct psl_decoder {
  psl_audio_info info;
  uint8_t *bytes;
  size_t nbytes;
  int is_mp3;
  /* WAV */
  size_t data_off, data_len;
  int fmt_tag; /* 1 = PCM, 3 = float */
  int block_align;
  uint64_t pos;
  /* MP3 */
  mp3dec_ex_t mp3;
};

static uint32_t rd32(const uint8_t *p) { return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24); }
static uint16_t rd16(const uint8_t *p) { return (uint16_t)(p[0] | (p[1] << 8)); }

static void copy_field(char *dst, size_t cap, const uint8_t *src, size_t n) {
  size_t k = 0;
  for (size_t i = 0; i < n && k + 1 < cap; i++) {
    unsigned char c = src[i];
    if (c == 0) break;
    if (c < 0x20) c = ' ';
    dst[k++] = (char)c;
  }
  dst[k] = 0;
  while (k > 0 && dst[k - 1] == ' ') dst[--k] = 0;
}

static int open_wav(psl_decoder *d, char *err, size_t el) {
  const uint8_t *b = d->bytes;
  size_t n = d->nbytes;
  if (n < 12 || (memcmp(b, "RIFF", 4) && memcmp(b, "RF64", 4)) || memcmp(b + 8, "WAVE", 4)) {
    snprintf(err, el, "not a RIFF/WAVE file"); return -1;
  }
  int rf64 = memcmp(b, "RF64", 4) == 0;
  uint64_t ds64_data = 0;
  size_t off = 12;
  int have_fmt = 0, have_data = 0;
  int channels = 0, rate = 0, bits = 0, tag = 0, align = 0;
  while (off + 8 <= n) {
    const uint8_t *c = b + off;
    uint32_t sz = rd32(c + 4);
    size_t body = off + 8;
    if (!memcmp(c, "ds64", 4) && sz >= 16 && body + 16 <= n) {
      ds64_data = (uint64_t)rd32(b + body + 8) | ((uint64_t)rd32(b + body + 12) << 32);
    } else if (!memcmp(c, "fmt ", 4) && sz >= 16 && body + 16 <= n) {
      tag = rd16(b + body);
      channels = rd16(b + body + 2);
      rate = (int)rd32(b + body + 4);
      align = rd16(b + body + 12);
      bits = rd16(b + body + 14);
      if (tag == 0xFFFE && sz >= 40 && body + 40 <= n) tag = rd16(b + body + 24); /* EXTENSIBLE subformat */
      have_fmt = 1;
    } else if (!memcmp(c, "data", 4)) {
      d->data_off = body;
      uint64_t len = sz;
      if (rf64 && sz == 0xFFFFFFFFu) len = ds64_data;
      if (body + len > n) len = n - body; /* truncated file: use what is there */
      d->data_len = (size_t)len;
      have_data = 1;
      off = body + (size_t)len + (len & 1);
      continue;
    } else if (!memcmp(c, "LIST", 4) && sz >= 4 && body + sz <= n && !memcmp(b + body, "INFO", 4)) {
      size_t p = body + 4, end = body + sz;
      while (p + 8 <= end) {
        uint32_t s2 = rd32(b + p + 4);
        if (p + 8 + s2 > end) break;
        if (!memcmp(b + p, "ICRD", 4)) copy_field(d->info.timestamp, sizeof d->info.timestamp, b + p + 8, s2);
        if (!memcmp(b + p, "INAM", 4)) copy_field(d->info.title, sizeof d->info.title, b + p + 8, s2);
        if (!memcmp(b + p, "IART", 4)) copy_field(d->info.artist, sizeof d->info.artist, b + p + 8, s2);
        p += 8 + s2 + (s2 & 1);
      }
    } else if (!memcmp(c, "bext", 4) && sz >= 338 && body + 338 <= n) {
      /* Broadcast Wave: OriginationDate (10) + OriginationTime (8) at offset 320 */
      if (!d->info.timestamp[0]) {
        char dt[20];
        copy_field(dt, 11, b + body + 320, 10);
        size_t l = strlen(dt);
        dt[l] = ' ';
        copy_field(dt + l + 1, 9, b + body + 330, 8);
        if (l) copy_field(d->info.timestamp, sizeof d->info.timestamp, (const uint8_t *)dt, strlen(dt));
      }
    }
    if (sz > n) break;
    off = body + sz + (sz & 1);
  }
  if (!have_fmt) { snprintf(err, el, "WAV file has no fmt chunk"); return -1; }
  if (!have_data) { snprintf(err, el, "WAV file has no data chunk"); return -1; }
  if (channels < 1 || channels > 16 || rate < 1000 || rate > 768000) { snprintf(err, el, "unsupported WAV layout (%d channels, %d Hz)", channels, rate); return -1; }
  if (!(tag == 1 && (bits == 8 || bits == 16 || bits == 24 || bits == 32)) && !(tag == 3 && (bits == 32 || bits == 64))) {
    snprintf(err, el, "unsupported WAV encoding (format %d, %d bits)", tag, bits); return -1;
  }
  int bps = bits / 8;
  if (align < bps * channels) align = bps * channels;
  d->fmt_tag = tag;
  d->block_align = align;
  psl_audio_info *I = &d->info;
  strcpy(I->format, "WAV");
  if (tag == 3) snprintf(I->codec, sizeof I->codec, "PCM float %d-bit", bits);
  else snprintf(I->codec, sizeof I->codec, bits == 8 ? "PCM unsigned 8-bit" : "PCM signed %d-bit", bits);
  I->sample_rate = rate;
  I->channels = channels;
  I->bits_per_sample = bits;
  I->is_float = tag == 3;
  I->total_frames = d->data_len / (size_t)align;
  I->duration_s = (double)I->total_frames / rate;
  I->bitrate_kbps = (double)rate * channels * bits / 1000.0;
  return 0;
}

static void id3_text(const uint8_t *p, size_t n, char *out, size_t cap) {
  if (n < 2) return;
  int enc = p[0];
  p++; n--;
  if (enc == 0 || enc == 3) { copy_field(out, cap, p, n); return; }
  /* UTF-16 with or without BOM: keep ASCII range only */
  size_t k = 0, i = 0;
  int be = (enc == 2);
  if (n >= 2 && p[0] == 0xFE && p[1] == 0xFF) { be = 1; i = 2; }
  else if (n >= 2 && p[0] == 0xFF && p[1] == 0xFE) { be = 0; i = 2; }
  for (; i + 1 < n && k + 1 < cap; i += 2) {
    unsigned c = be ? (unsigned)(p[i] << 8 | p[i + 1]) : (unsigned)(p[i] | p[i + 1] << 8);
    if (c == 0) break;
    out[k++] = (c >= 0x20 && c < 0x7F) ? (char)c : '?';
  }
  out[k] = 0;
}
static void parse_id3(psl_decoder *d) {
  const uint8_t *b = d->bytes;
  size_t n = d->nbytes;
  if (n < 10 || memcmp(b, "ID3", 3)) return;
  int ver = b[3];
  size_t tag = ((size_t)(b[6] & 0x7f) << 21) | ((size_t)(b[7] & 0x7f) << 14) | ((size_t)(b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  size_t p = 10, end = 10 + tag;
  if (end > n) end = n;
  if (ver < 3) return; /* ID3v2.2 frames not parsed */
  while (p + 10 <= end) {
    const uint8_t *f = b + p;
    if (f[0] == 0) break;
    size_t fs = (ver == 4) ? (((size_t)(f[4] & 0x7f) << 21) | ((size_t)(f[5] & 0x7f) << 14) | ((size_t)(f[6] & 0x7f) << 7) | (f[7] & 0x7f))
                           : (((size_t)f[4] << 24) | ((size_t)f[5] << 16) | ((size_t)f[6] << 8) | f[7]);
    if (p + 10 + fs > end) break;
    const uint8_t *body = f + 10;
    if (!memcmp(f, "TIT2", 4)) id3_text(body, fs, d->info.title, sizeof d->info.title);
    else if (!memcmp(f, "TPE1", 4)) id3_text(body, fs, d->info.artist, sizeof d->info.artist);
    else if ((!memcmp(f, "TDRC", 4) || !memcmp(f, "TYER", 4)) && !d->info.timestamp[0]) id3_text(body, fs, d->info.timestamp, sizeof d->info.timestamp);
    p += 10 + fs;
  }
}

static int open_mp3(psl_decoder *d, char *err, size_t el) {
  int r = mp3dec_ex_open_buf(&d->mp3, d->bytes, d->nbytes, MP3D_SEEK_TO_SAMPLE);
  if (r || d->mp3.info.channels < 1 || d->mp3.info.hz < 1) { snprintf(err, el, "could not decode MP3 (error %d)", r); return -1; }
  d->is_mp3 = 1;
  psl_audio_info *I = &d->info;
  strcpy(I->format, "MP3");
  snprintf(I->codec, sizeof I->codec, "MPEG Layer %d", d->mp3.info.layer);
  if (d->mp3.info.layer == 3) {
    if (d->mp3.info.hz >= 32000) strcpy(I->codec, "MPEG-1 Layer III");
    else if (d->mp3.info.hz >= 16000) strcpy(I->codec, "MPEG-2 Layer III");
    else strcpy(I->codec, "MPEG-2.5 Layer III");
  }
  I->sample_rate = d->mp3.info.hz;
  I->channels = d->mp3.info.channels;
  I->bits_per_sample = 0;
  I->is_float = 1;
  I->total_frames = d->mp3.samples / (uint64_t)I->channels;
  I->duration_s = (double)I->total_frames / I->sample_rate;
  /* average bitrate from the audio payload size and duration */
  size_t payload = d->nbytes;
  if (d->mp3.end_offset > d->mp3.start_offset) payload = (size_t)(d->mp3.end_offset - d->mp3.start_offset);
  I->bitrate_kbps = I->duration_s > 0 ? payload * 8.0 / I->duration_s / 1000.0 : d->mp3.info.bitrate_kbps;
  parse_id3(d);
  return 0;
}

psl_decoder *psl_decoder_open(const uint8_t *bytes, size_t n, char *err, size_t el) {
  if (!bytes || n < 4) { snprintf(err, el, "empty file"); return NULL; }
  psl_decoder *d = (psl_decoder *)calloc(1, sizeof(*d));
  if (!d) { snprintf(err, el, "out of memory"); return NULL; }
  d->bytes = (uint8_t *)malloc(n);
  if (!d->bytes) { free(d); snprintf(err, el, "out of memory (file of %zu bytes)", n); return NULL; }
  memcpy(d->bytes, bytes, n);
  d->nbytes = n;
  d->info.file_bytes = n;
  psl_sha256_hex(d->bytes, n, d->info.sha256);
  int r;
  if (n >= 12 && (!memcmp(bytes, "RIFF", 4) || !memcmp(bytes, "RF64", 4))) r = open_wav(d, err, el);
  else r = open_mp3(d, err, el);
  if (r) { psl_decoder_close(d); return NULL; }
  return d;
}
const psl_audio_info *psl_decoder_info(const psl_decoder *d) { return &d->info; }
const uint8_t *psl_decoder_bytes(const psl_decoder *d, size_t *n) { *n = d->nbytes; return d->bytes; }

int psl_decoder_seek(psl_decoder *d, uint64_t frame) {
  if (frame > d->info.total_frames) frame = d->info.total_frames;
  if (d->is_mp3) return mp3dec_ex_seek(&d->mp3, frame * (uint64_t)d->info.channels);
  d->pos = frame;
  return 0;
}

size_t psl_decoder_read(psl_decoder *d, float *out, size_t max_frames) {
  int ch = d->info.channels;
  if (d->is_mp3) {
    size_t got = mp3dec_ex_read(&d->mp3, out, max_frames * (size_t)ch);
    return got / (size_t)ch;
  }
  uint64_t left = d->info.total_frames - d->pos;
  size_t nf = max_frames < left ? max_frames : (size_t)left;
  const uint8_t *p = d->bytes + d->data_off + (size_t)d->pos * (size_t)d->block_align;
  int bits = d->info.bits_per_sample;
  for (size_t f = 0; f < nf; f++) {
    const uint8_t *q = p + f * (size_t)d->block_align;
    for (int c = 0; c < ch; c++) {
      float v;
      if (d->fmt_tag == 3) {
        if (bits == 32) { float x; memcpy(&x, q + 4 * c, 4); v = x; }
        else { double x; memcpy(&x, q + 8 * c, 8); v = (float)x; }
      } else if (bits == 16) v = (float)(int16_t)rd16(q + 2 * c) / 32768.0f;
      else if (bits == 24) {
        const uint8_t *s = q + 3 * c;
        int32_t x = (int32_t)((uint32_t)s[0] << 8 | (uint32_t)s[1] << 16 | (uint32_t)s[2] << 24) >> 8;
        v = (float)((double)x / 8388608.0);
      } else if (bits == 32) v = (float)((double)(int32_t)rd32(q + 4 * c) / 2147483648.0);
      else v = ((float)q[c] - 128.0f) / 128.0f;
      out[f * (size_t)ch + (size_t)c] = v;
    }
  }
  d->pos += nf;
  return nf;
}

void psl_decoder_close(psl_decoder *d) {
  if (!d) return;
  if (d->is_mp3) mp3dec_ex_close(&d->mp3);
  free(d->bytes);
  free(d);
}

/* ---- WAV writer ---- */
static void wr16(uint8_t *p, uint16_t v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); }
static void wr32(uint8_t *p, uint32_t v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); p[2] = (uint8_t)(v >> 16); p[3] = (uint8_t)(v >> 24); }
uint8_t *psl_wav_write(const float *x, size_t frames, int ch, int fs, int fmt, size_t *out_len) {
  int bits = fmt == 24 ? 24 : (fmt == 32 ? 32 : 16);
  int isf = fmt == 32;
  size_t bps = (size_t)bits / 8, data = frames * (size_t)ch * bps;
  size_t total = 44 + data;
  uint8_t *b = (uint8_t *)malloc(total);
  if (!b) return NULL;
  memcpy(b, "RIFF", 4); wr32(b + 4, (uint32_t)(total - 8)); memcpy(b + 8, "WAVE", 4);
  memcpy(b + 12, "fmt ", 4); wr32(b + 16, 16); wr16(b + 20, isf ? 3 : 1); wr16(b + 22, (uint16_t)ch);
  wr32(b + 24, (uint32_t)fs); wr32(b + 28, (uint32_t)(fs * ch * (int)bps)); wr16(b + 32, (uint16_t)(ch * (int)bps)); wr16(b + 34, (uint16_t)bits);
  memcpy(b + 36, "data", 4); wr32(b + 40, (uint32_t)data);
  uint8_t *p = b + 44;
  for (size_t i = 0; i < frames * (size_t)ch; i++) {
    double v = x[i];
    if (isf) { float f = (float)v; memcpy(p, &f, 4); p += 4; continue; }
    if (v > 1.0) v = 1.0;
    if (v < -1.0) v = -1.0;
    if (bits == 16) {
      long s = lrint(v * 32768.0); if (s > 32767) s = 32767; if (s < -32768) s = -32768;
      wr16(p, (uint16_t)(int16_t)s); p += 2;
    } else {
      long s = lrint(v * 8388608.0); if (s > 8388607) s = 8388607; if (s < -8388608) s = -8388608;
      p[0] = (uint8_t)s; p[1] = (uint8_t)(s >> 8); p[2] = (uint8_t)(s >> 16); p += 3;
    }
  }
  *out_len = total;
  return b;
}
