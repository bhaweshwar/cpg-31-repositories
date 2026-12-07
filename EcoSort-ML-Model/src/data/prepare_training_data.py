
import csv
import shutil
from pathlib import Path
from collections import Counter

CSV_PATH = Path("/mnt/c/EcoSort-ML/artifacts/dataset_audit/dataset_split_v1.csv")
OUTPUT_DIR = Path.home() / "EcoSort-ML" / "data" / "prepared_v1"
CLASSES = ["Wet", "Dry", "E-Waste", "Metal"]

def resolve_path(path):
    if path.startswith("C:\\Users\\Vipin\\OneDrive\\Desktop\\EcoSort_Dataset\\"):
        suffix = path.split("EcoSort_Dataset\\", 1)[1]
        return Path("/mnt/c/Users/Vipin/OneDrive/Desktop/EcoSort_Dataset") / suffix.replace("\\", "/")
    if path.startswith("C:\\EcoSort-ML\\"):
        suffix = path.split("C:\\EcoSort-ML\\", 1)[1]
        return Path("/mnt/c/EcoSort-ML") / suffix.replace("\\", "/")
    return None

counts = Counter()
missing = []
manifest_out = OUTPUT_DIR / "prepared_manifest.csv"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

with CSV_PATH.open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))

selected = [
    row for row in rows
    if row["selected_for_dataset"].strip().lower() == "true"
    and row["manifest_decision"] == "include"
    and row["label"] in CLASSES
]

with manifest_out.open("w", newline="", encoding="utf-8") as out:
    fields = ["label", "split", "source_path", "prepared_path", "sha256"]
    writer = csv.DictWriter(out, fieldnames=fields)
    writer.writeheader()

    for index, row in enumerate(selected, start=1):
        source = resolve_path(row["path"])
        if source is None or not source.is_file():
            missing.append(row["path"])
            continue

        label = row["label"]
        split = row["split"]
        destination = OUTPUT_DIR / split / label / f"{row['sha256']}{source.suffix.lower()}"
        destination.parent.mkdir(parents=True, exist_ok=True)

        if not destination.exists():
            shutil.copy2(source, destination)

        writer.writerow({
            "label": label,
            "split": split,
            "source_path": row["path"],
            "prepared_path": str(destination),
            "sha256": row["sha256"],
        })
        counts[(split, label)] += 1

        if index % 1000 == 0:
            print(f"Processed {index:,}/{len(selected):,} selected records")

print("\nPrepared counts:")
for split in ["train", "validation", "test"]:
    for label in CLASSES:
        print(f"{split:10s} {label:8s} {counts[(split, label)]:6,d}")

print(f"\nManifest: {manifest_out}")
print(f"Missing source files: {len(missing)}")
if missing:
    print("First 10 missing paths:")
    for path in missing[:10]:
        print(path)
    raise SystemExit("Dataset preparation stopped because files are missing.")

print("Dataset preparation complete.")
