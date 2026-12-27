# Signing key

`pocket-sound-lab.keystore` signs every Pocket Sound Lab APK. It is kept in
the repository on purpose, so that every build is signed with the same key and
each new version installs over the previous one. Never replace it: Android
refuses to update an app whose signing key changed.

Store and key password: `android`. Alias: `pocketsoundlab`.
Certificate SHA-256: 0A:39:80:95:46:13:27:AB:22:28:39:94:EF:BE:3C:37:84:AB:6B:9C:47:8F:3C:4F:5C:87:9F:9A:45:12:CA:42
