import tensorflow as tf
from pathlib import Path

MODEL_PATH = Path("artifacts/v1/best_model.keras")
OUTPUT_DIR = Path("artifacts/tflite")

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

model = tf.keras.models.load_model(MODEL_PATH)

def convert_model(optimization, filename):
    converter = tf.lite.TFLiteConverter.from_keras_model(model)

    if optimization:
        converter.optimizations = [tf.lite.Optimize.DEFAULT]

    tflite_model = converter.convert()

    output_path = OUTPUT_DIR / filename
    output_path.write_bytes(tflite_model)

    size_mb = output_path.stat().st_size / (1024 * 1024)

    print(f"\nSaved: {output_path}")
    print(f"Size: {size_mb:.2f} MB")

    return output_path

convert_model(
    None,
    "ecosort_float32.tflite"
)

convert_model(
    tf.lite.Optimize.DEFAULT,
    "ecosort_dynamic_quantized.tflite"
)

converter = tf.lite.TFLiteConverter.from_keras_model(model)
converter.optimizations = [tf.lite.Optimize.DEFAULT]
converter.target_spec.supported_types = [tf.float16]

float16_model = converter.convert()

float16_path = OUTPUT_DIR / "ecosort_float16.tflite"
float16_path.write_bytes(float16_model)

print(f"\nSaved: {float16_path}")
print(f"Size: {float16_path.stat().st_size / (1024 * 1024):.2f} MB")

print("\nTFLite conversion completed.")
