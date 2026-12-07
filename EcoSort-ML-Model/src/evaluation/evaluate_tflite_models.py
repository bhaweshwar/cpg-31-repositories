
import csv
import json
import time
from pathlib import Path

import numpy as np
import tensorflow as tf
from PIL import Image, ImageOps
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)

ROOT = Path.home() / "EcoSort-ML"
CLASSES = ["Wet", "Dry", "E-Waste", "Metal"]
IMAGE_SIZE = 224

MANIFEST = ROOT / "data/prepared_v1/prepared_manifest.csv"
KERAS_PATH = ROOT / "artifacts/v1/best_model.keras"
TFLITE_DIR = ROOT / "artifacts/tflite"
OUTPUT_DIR = ROOT / "artifacts/tflite/evaluation"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

def load_image(path):
    with Image.open(path) as img:
        try:
            img = ImageOps.exif_transpose(img)
        except (SyntaxError, ValueError, OSError):
            pass

        img.load()
        img = img.convert("RGB")
        img = img.resize((IMAGE_SIZE, IMAGE_SIZE))

        return np.asarray(img, dtype=np.float32)

def load_test_data():
    with MANIFEST.open(newline="", encoding="utf-8") as file:
        rows = list(csv.DictReader(file))

    data = []

    for row in rows:
        if row["split"] != "test":
            continue

        if row["label"] not in CLASSES:
            continue

        path = Path(row["prepared_path"])

        if not path.is_file():
            raise FileNotFoundError(path)

        data.append((path, CLASSES.index(row["label"])))

    if not data:
        raise RuntimeError("No test images found.")

    return data

def predict_keras(model, data):
    predictions = []
    labels = []

    start = time.perf_counter()

    for path, label in data:
        image = load_image(path)
        image = np.expand_dims(image, axis=0)

        output = model(image, training=False).numpy()

        predictions.append(int(np.argmax(output[0])))
        labels.append(label)

    elapsed = time.perf_counter() - start

    return np.array(labels), np.array(predictions), elapsed

def predict_tflite(model_path, data):
    interpreter = tf.lite.Interpreter(
        model_path=str(model_path),
        num_threads=4,
    )
    interpreter.allocate_tensors()

    input_details = interpreter.get_input_details()[0]
    output_details = interpreter.get_output_details()[0]

    input_index = input_details["index"]
    output_index = output_details["index"]

    input_dtype = input_details["dtype"]
    output_dtype = output_details["dtype"]

    input_scale, input_zero = input_details["quantization"]
    output_scale, output_zero = output_details["quantization"]

    predictions = []
    labels = []

    warmup = load_image(data[0][0])[None, ...]

    if input_dtype in (np.int8, np.uint8):
        warmup = np.round(warmup / input_scale + input_zero)
        warmup = np.clip(
            warmup,
            np.iinfo(input_dtype).min,
            np.iinfo(input_dtype).max,
        ).astype(input_dtype)
    else:
        warmup = warmup.astype(input_dtype)

    interpreter.set_tensor(input_index, warmup)
    interpreter.invoke()

    start = time.perf_counter()

    for path, label in data:
        image = load_image(path)[None, ...]

        if input_dtype in (np.int8, np.uint8):
            image = np.round(image / input_scale + input_zero)
            image = np.clip(
                image,
                np.iinfo(input_dtype).min,
                np.iinfo(input_dtype).max,
            ).astype(input_dtype)
        else:
            image = image.astype(input_dtype)

        interpreter.set_tensor(input_index, image)
        interpreter.invoke()

        output = interpreter.get_tensor(output_index)[0]

        if output_dtype in (np.int8, np.uint8):
            output = (output.astype(np.float32) - output_zero) * output_scale

        predictions.append(int(np.argmax(output)))
        labels.append(label)

    elapsed = time.perf_counter() - start

    return np.array(labels), np.array(predictions), elapsed

data = load_test_data()

print(f"Test images: {len(data)}")
print("Classes:", CLASSES)

keras_model = tf.keras.models.load_model(KERAS_PATH)

print("\nEvaluating original Keras model...")

truth, keras_predictions, keras_time = predict_keras(
    keras_model, data
)

results = []
all_predictions = {"Keras": keras_predictions}

def evaluate(name, predictions, elapsed):
    accuracy = accuracy_score(truth, predictions)
    macro_f1 = f1_score(
        truth,
        predictions,
        labels=list(range(len(CLASSES))),
        average="macro",
        zero_division=0,
    )

    agreement = np.mean(predictions == keras_predictions)

    results.append({
        "model": name,
        "accuracy": accuracy,
        "macro_f1": macro_f1,
        "keras_agreement": agreement,
        "total_time_seconds": elapsed,
        "average_inference_ms": elapsed / len(data) * 1000,
    })

    print(f"\n{'=' * 55}")
    print(name)
    print(f"Accuracy: {accuracy:.4f}")
    print(f"Macro F1: {macro_f1:.4f}")
    print(f"Keras prediction agreement: {agreement:.4f}")
    print(f"Average inference: {elapsed / len(data) * 1000:.2f} ms")

    print(classification_report(
        truth,
        predictions,
        labels=list(range(len(CLASSES))),
        target_names=CLASSES,
        zero_division=0,
    ))

    matrix = confusion_matrix(
        truth,
        predictions,
        labels=list(range(len(CLASSES))),
    )

    np.savetxt(
        OUTPUT_DIR / f"{name}_confusion_matrix.csv",
        matrix,
        delimiter=",",
        fmt="%d",
    )

    with (OUTPUT_DIR / f"{name}_report.json").open("w") as file:
        json.dump(
            classification_report(
                truth,
                predictions,
                labels=list(range(len(CLASSES))),
                target_names=CLASSES,
                output_dict=True,
                zero_division=0,
            ),
            file,
            indent=2,
        )

print("\nEvaluating TFLite models...")

evaluate("keras", keras_predictions, keras_time)

for filename in [
    "ecosort_float32.tflite",
    "ecosort_dynamic_quantized.tflite",
    "ecosort_float16.tflite",
]:
    model_path = TFLITE_DIR / filename

    print(f"\nLoading {filename}")

    labels, predictions, elapsed = predict_tflite(
        model_path, data
    )

    if not np.array_equal(labels, truth):
        raise RuntimeError("Test labels do not match.")

    name = filename.replace(".tflite", "")

    all_predictions[name] = predictions
    evaluate(name, predictions, elapsed)

with (OUTPUT_DIR / "comparison.csv").open(
    "w", newline=""
) as file:
    writer = csv.DictWriter(
        file,
        fieldnames=results[0].keys(),
    )
    writer.writeheader()
    writer.writerows(results)

print("\nEvaluation completed.")
print("Results saved to:", OUTPUT_DIR)
