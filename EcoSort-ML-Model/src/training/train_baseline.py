
import os
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import csv
import json
import numpy as np
import tensorflow as tf
from pathlib import Path
from collections import Counter
from sklearn.utils.class_weight import compute_class_weight
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    f1_score,
)

SEED = 42
IMAGE_SIZE = 224
BATCH_SIZE = 4
HEAD_EPOCHS = 12
FINE_TUNE_EPOCHS = 10
CLASSES = ["Wet", "Dry", "E-Waste", "Metal"]

ROOT = Path.home() / "EcoSort-ML"
MANIFEST = ROOT / "data/prepared_v1/prepared_manifest.csv"
OUTPUT = ROOT / "artifacts/v1"
OUTPUT.mkdir(parents=True, exist_ok=True)

tf.keras.utils.set_random_seed(SEED)
tf.config.experimental.enable_op_determinism()

gpus = tf.config.list_physical_devices("GPU")
if not gpus:
    raise RuntimeError("TensorFlow cannot detect a GPU.")

for gpu in gpus:
    tf.config.experimental.set_memory_growth(gpu, True)

class_to_id = {name: i for i, name in enumerate(CLASSES)}

with MANIFEST.open(newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))

records = []
for row in rows:
    if row["label"] not in class_to_id:
        continue
    path = Path(row["prepared_path"])
    if not path.is_file():
        raise FileNotFoundError(path)
    records.append((str(path), class_to_id[row["label"]], row["split"]))

split_data = {
    split: [(p, y) for p, y, s in records if s == split]
    for split in ("train", "validation", "test")
}

if not all(split_data.values()):
    raise RuntimeError("One or more dataset splits are empty.")

for split, items in split_data.items():
    print(f"{split}: {len(items):,} images")
    print(dict(Counter(CLASSES[y] for _, y in items)))

train_labels = np.array([y for _, y in split_data["train"]])
weights = compute_class_weight(
    class_weight="balanced",
    classes=np.arange(len(CLASSES)),
    y=train_labels,
)
class_weights = {i: float(w) for i, w in enumerate(weights)}
print("Class weights:", {CLASSES[i]: round(w, 3) for i, w in class_weights.items()})

AUTOTUNE = tf.data.AUTOTUNE


def load_image(path, label):
    def decode_with_pillow(file_path):
        from PIL import Image, ImageOps
        import numpy as np

        filename = file_path.numpy().decode("utf-8")

        with Image.open(filename) as img:
            try:
                img = ImageOps.exif_transpose(img)
            except (SyntaxError, ValueError, OSError):
                pass

            img.load()
            img = img.convert("RGB")
            img = img.resize((IMAGE_SIZE, IMAGE_SIZE))
            return np.asarray(img, dtype=np.float32)

    image = tf.py_function(
        func=decode_with_pillow,
        inp=[path],
        Tout=tf.float32,
    )
    image.set_shape((IMAGE_SIZE, IMAGE_SIZE, 3))
    return image, label


def make_dataset(items, training=False):
    paths = [p for p, _ in items]
    labels = [y for _, y in items]
    ds = tf.data.Dataset.from_tensor_slices((paths, labels))
    if training:
        ds = ds.shuffle(
            min(len(items), 10000), seed=SEED, reshuffle_each_iteration=True
        )
    ds = ds.map(load_image, num_parallel_calls=AUTOTUNE)
    ds = ds.batch(BATCH_SIZE)
    return ds.prefetch(AUTOTUNE)

train_ds = make_dataset(split_data["train"], training=True)
val_ds = make_dataset(split_data["validation"])
test_ds = make_dataset(split_data["test"])

augmentation = tf.keras.Sequential([
    tf.keras.layers.RandomFlip("horizontal"),
    tf.keras.layers.RandomRotation(0.08),
    tf.keras.layers.RandomZoom(0.12),
    tf.keras.layers.RandomContrast(0.12),
], name="augmentation")

backbone = tf.keras.applications.EfficientNetV2S(
    include_top=False,
    weights="imagenet",
    input_shape=(IMAGE_SIZE, IMAGE_SIZE, 3),
    include_preprocessing=True,
)
backbone.trainable = False

inputs = tf.keras.Input((IMAGE_SIZE, IMAGE_SIZE, 3))
x = augmentation(inputs)
x = backbone(x, training=False)
x = tf.keras.layers.GlobalAveragePooling2D()(x)
x = tf.keras.layers.Dropout(0.4)(x)
x = tf.keras.layers.Dense(
    256,
    activation="relu",
    kernel_regularizer=tf.keras.regularizers.l2(1e-4),
)(x)
x = tf.keras.layers.Dropout(0.3)(x)
outputs = tf.keras.layers.Dense(len(CLASSES), activation="softmax")(x)
model = tf.keras.Model(inputs, outputs)

class ValidationMetrics(tf.keras.callbacks.Callback):
    def __init__(self, dataset):
        super().__init__()
        self.dataset = dataset
        self.best_f1 = -1.0

    def on_epoch_end(self, epoch, logs=None):
        truth, predicted = [], []
        for images, labels in self.dataset:
            probabilities = self.model(images, training=False).numpy()
            truth.extend(labels.numpy().tolist())
            predicted.extend(np.argmax(probabilities, axis=1).tolist())

        score = f1_score(
          truth,
          predicted,
          labels=list(range(len(CLASSES))),
          average="macro",
          zero_division=0,
        )
        if logs is not None:
            logs["val_macro_f1"] = score

        print(f"\nValidation macro-F1: {score:.4f}")
        print(classification_report(
            truth, predicted, labels=list(range(len(CLASSES))),
            target_names=CLASSES, zero_division=0
        ))

        if score > self.best_f1:
            self.best_f1 = score
            self.model.save(OUTPUT / "best_model.keras")
            print("Saved best validation macro-F1 model.")

def callbacks():
    return [
        ValidationMetrics(val_ds),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss", factor=0.3, patience=2, min_lr=1e-7
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss", patience=4, restore_best_weights=True
        ),
        tf.keras.callbacks.CSVLogger(OUTPUT / "training_history.csv", append=True),
    ]

model.compile(
    optimizer=tf.keras.optimizers.Adam(learning_rate=3e-4),
    loss="sparse_categorical_crossentropy",
    metrics=["accuracy"],
)

print("\nStage 1: training classification head")
model.fit(
    train_ds,
    validation_data=val_ds,
    epochs=HEAD_EPOCHS,
    class_weight=class_weights,
    callbacks=callbacks(),
)

print("\nStage 2: fine-tuning upper backbone layers")
backbone.trainable = True
for layer in backbone.layers[:-30]:
    layer.trainable = False
for layer in backbone.layers:
    if isinstance(layer, tf.keras.layers.BatchNormalization):
        layer.trainable = False

model.compile(
    optimizer=tf.keras.optimizers.Adam(learning_rate=1e-5),
    loss="sparse_categorical_crossentropy",
    metrics=["accuracy"],
)

model.fit(
    train_ds,
    validation_data=val_ds,
    epochs=FINE_TUNE_EPOCHS,
    class_weight=class_weights,
    callbacks=callbacks(),
)

print("\nLoading best checkpoint for final test evaluation")
best_model = tf.keras.models.load_model(OUTPUT / "best_model.keras")
truth, predicted = [], []

for images, labels in test_ds:
    probabilities = best_model(images, training=False).numpy()
    truth.extend(labels.numpy().tolist())
    predicted.extend(np.argmax(probabilities, axis=1).tolist())

report = classification_report(
    truth, predicted, labels=list(range(len(CLASSES))),
    target_names=CLASSES, output_dict=True, zero_division=0
)
matrix = confusion_matrix(truth, predicted, labels=list(range(len(CLASSES))))

with (OUTPUT / "test_metrics.json").open("w") as f:
    json.dump(report, f, indent=2)

np.savetxt(OUTPUT / "test_confusion_matrix.csv", matrix, delimiter=",", fmt="%d")

print(classification_report(
    truth, predicted, labels=list(range(len(CLASSES))),
    target_names=CLASSES, zero_division=0
))
print("Confusion matrix (rows=true, columns=predicted):")
print(matrix)
print("Saved model and metrics to:", OUTPUT)
