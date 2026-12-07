# EcoSort – 4-Class Waste Classification Model

## 1. Project Overview

This repository contains the Machine Learning component of **EcoSort**, an AI-powered waste segregation system developed as part of our capstone project.

The model classifies waste images into four categories:

- Wet
- Dry
- E-Waste
- Metal

The trained model is converted into TensorFlow Lite format for lightweight inference and integration with the EcoSort hardware system.

## 2. Model Architecture

**Primary Architecture:** EfficientNetV2-S

The model uses transfer learning with a pretrained EfficientNetV2-S backbone.

**Key model details:**

- Input image size: 224 × 224 × 3
- Number of output classes: 4
- Transfer learning followed by fine-tuning
- Data augmentation
- Class-weighted training to address class imbalance
- Dropout and L2 regularization

**Training approach:**

1. Train the classification head while keeping the pretrained backbone frozen.
2. Fine-tune the final 30 layers of the backbone to adapt the model to the waste classification task.

## 3. Dataset

The final prepared dataset contains **40,149 images** collected and consolidated from multiple waste-classification sources.

### Class distribution

| Class | Number of Images |
|---|---:|
| Wet | 14,621 |
| Dry | 12,133 |
| E-Waste | 9,616 |
| Metal | 3,779 |
| **Total** | **40,149** |

### Dataset split

The dataset was divided into training, validation and testing sets using an 80:10:10 split.

| Dataset Split | Number of Images |
|---|---:|
| Training | 32,119 |
| Validation | 4,015 |
| Testing | 4,015 |
| **Total** | **40,149** |

Original dataset images are not included in this repository.

## 4. Model Evaluation

The model was evaluated using the following performance metrics:

- Accuracy
- Precision
- Recall
- F1-score
- Confusion Matrix

### Keras model performance

- **Accuracy:** 97.78%
- **Macro F1-score:** 97.26%

### TensorFlow Lite model performance

The dynamic-quantized TensorFlow Lite model achieved:

- **Accuracy:** 97.68%
- **Macro F1-score:** 97.02%

The dynamic-quantized model was selected for deployment because of its smaller model size while maintaining strong classification performance.

Detailed evaluation reports and confusion matrices for the different model variants are available in the `evaluation/` directory.

## 5. Repository Structure

```text
EcoSort ML Model/
│
├── README.md
│
├── src/
│   ├── training/
│   │   ├── train_baseline.py
│   │   └── convert_to_tflite.py
│   │
│   ├── data/
│   │   └── prepare_training_data.py
│   │
│   └── evaluation/
│       └── evaluate_tflite_models.py
│
├── deployment/
│   ├── ecosort_model.tflite
│   ├── inference.py
│   ├── labels.txt
│   └── preprocessing.txt
│
└── evaluation/
    ├── comparison.csv
    ├── training_history.csv
    ├── test_metrics.json
    ├── test_confusion_matrix.csv
    ├── keras_report.json
    ├── keras_confusion_matrix.csv
    ├── ecosort_dynamic_quantized_report.json
    ├── ecosort_dynamic_quantized_confusion_matrix.csv
    ├── ecosort_float16_report.json
    ├── ecosort_float16_confusion_matrix.csv
    ├── ecosort_float32_report.json
    └── ecosort_float32_confusion_matrix.csv
```

## 6. Deployment

The `deployment/` directory contains the selected TensorFlow Lite model and supporting inference files.

| File | Description |
|---|---|
| `ecosort_model.tflite` | Dynamic-quantized TensorFlow Lite model |
| `inference.py` | Image inference logic |
| `labels.txt` | Class labels |
| `preprocessing.txt` | Input preprocessing specifications |

The TensorFlow Lite model is intended for integration with the EcoSort hardware system.

## 7. Reproducing the Work

The repository includes scripts for:

- Preparing training data
- Training the classification model
- Converting the trained model to TensorFlow Lite
- Evaluating TensorFlow Lite model variants

To reproduce training, prepare the dataset in the structure expected by the scripts and install the required Python dependencies.

The original dataset images and intermediate Keras model weights are not included in this repository.

---

**Project:** EcoSort – AI-Automated Waste Segregation & IoT Management System

**Component:** Machine Learning – 4-Class Waste Classification