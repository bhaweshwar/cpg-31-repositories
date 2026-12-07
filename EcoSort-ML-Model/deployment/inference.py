
import argparse
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

try:
    from tflite_runtime.interpreter import Interpreter
except ImportError:
    import tensorflow as tf
    Interpreter = tf.lite.Interpreter


BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "ecosort_model.tflite"
LABELS_PATH = BASE_DIR / "labels.txt"

IMAGE_SIZE = 224


def load_labels():
    with LABELS_PATH.open("r", encoding="utf-8") as file:
        return [line.strip() for line in file if line.strip()]


def preprocess_image(image_path):
    with Image.open(image_path) as image:
        try:
            image = ImageOps.exif_transpose(image)
        except (SyntaxError, ValueError, OSError):
            pass

        image.load()
        image = image.convert("RGB")
        image = image.resize((IMAGE_SIZE, IMAGE_SIZE))

        array = np.asarray(image, dtype=np.float32)

    return np.expand_dims(array, axis=0)


def get_scores(output, details):
    dtype = details["dtype"]

    if dtype in (np.int8, np.uint8):
        scale, zero_point = details["quantization"]

        if scale:
            output = (output.astype(np.float32) - zero_point) * scale
        else:
            output = output.astype(np.float32)

    output = np.asarray(output, dtype=np.float32).flatten()

    if not np.all(np.isfinite(output)):
        raise ValueError("Model returned invalid prediction values.")

    if np.all(output >= 0) and np.all(output <= 1) and np.isclose(output.sum(), 1.0, atol=0.05):
        return output

    shifted = output - np.max(output)
    probabilities = np.exp(shifted)
    return probabilities / probabilities.sum()


class EcoSortClassifier:

    def __init__(self, model_path=MODEL_PATH):
        self.labels = load_labels()

        self.interpreter = Interpreter(
            model_path=str(model_path),
            num_threads=4
        )

        self.interpreter.allocate_tensors()

        self.input_details = self.interpreter.get_input_details()[0]
        self.output_details = self.interpreter.get_output_details()[0]

        input_shape = self.input_details["shape"]

        if tuple(input_shape) != (1, IMAGE_SIZE, IMAGE_SIZE, 3):
            raise ValueError(f"Unexpected model input shape: {input_shape}")

        if len(self.labels) != self.output_details["shape"][-1]:
            raise ValueError("Number of labels does not match model outputs.")

    def predict(self, image_path):
        image = preprocess_image(image_path)

        input_dtype = self.input_details["dtype"]

        if input_dtype in (np.int8, np.uint8):
            scale, zero_point = self.input_details["quantization"]

            if not scale:
                raise ValueError("Invalid input quantization parameters.")

            image = np.round(image / scale + zero_point)
            image = np.clip(
                image,
                np.iinfo(input_dtype).min,
                np.iinfo(input_dtype).max
            )

        image = image.astype(input_dtype)

        self.interpreter.set_tensor(
            self.input_details["index"],
            image
        )

        start = time.perf_counter()
        self.interpreter.invoke()
        inference_time = (time.perf_counter() - start) * 1000

        output = self.interpreter.get_tensor(
            self.output_details["index"]
        )[0]

        scores = get_scores(output, self.output_details)

        predicted_index = int(np.argmax(scores))

        return {
            "class": self.labels[predicted_index],
            "confidence": float(scores[predicted_index]),
            "scores": {
                label: float(score)
                for label, score in zip(self.labels, scores)
            },
            "inference_ms": inference_time
        }


def main():
    parser = argparse.ArgumentParser(
        description="EcoSort waste classification using TensorFlow Lite"
    )

    parser.add_argument("image", help="Path to input image")
    parser.add_argument(
        "--model",
        default=str(MODEL_PATH),
        help="Path to TFLite model"
    )

    args = parser.parse_args()

    image_path = Path(args.image)
    model_path = Path(args.model)

    if not image_path.is_file():
        raise FileNotFoundError(f"Image not found: {image_path}")

    if not model_path.is_file():
        raise FileNotFoundError(f"Model not found: {model_path}")

    classifier = EcoSortClassifier(model_path)
    result = classifier.predict(image_path)

    print("\n========== ECOSORT PREDICTION ==========")
    print(f"Image: {image_path.name}")
    print(f"Predicted class: {result['class']}")
    print(f"Confidence: {result['confidence'] * 100:.2f}%")
    print(f"Inference time: {result['inference_ms']:.2f} ms")

    print("\nClass scores:")

    for label, score in result["scores"].items():
        print(f"{label:10s}: {score * 100:.2f}%")

    print("========================================")


if __name__ == "__main__":
    main()
