# Sample research datasets

demonstration-study-dataset.csv
The dataset of the demonstration study (Research Laboratory > Open the demonstration study), as exported by the app (Research Laboratory, project menu ⋯ > Export dataset as CSV): one row per recording of the 20 demonstration sounds in samples/audio, with every extracted acoustic variable. The sounds are synthetic models, so the dataset shows how the laboratory works; it says nothing about real rain, birds or machines, and it holds no human data. To get the whole study as a project archive, load the demonstration study in the app and use Saved Projects, the project's menu ⋯ > Export as ZIP.

human-responses-template.csv
A template for adding listening ratings and externally measured values to the demonstration study with Research Laboratory > Import CSV. The rows name the 20 recordings and one participant; the rating and heart-rate columns are empty on purpose, because the project has no real measurements to put there. Fill them in with your own data, add rows for more participants or sessions, rename or add columns as needed: columns named like the observation fields (condition, group, order, volume, equipment, environment, notes) fill those fields, and every other column becomes a variable of the project. Empty cells are treated as missing values.

statistics/
The statistical validation datasets used by tests/validate.py, generated with fixed seeds: known positive and negative correlations, uncorrelated variables, a monotone curved relation, known regression coefficients, missing values, an outlier, a constant variable, and two and three groups with known means. They are synthetic and only for checking the statistics engine.
