from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from ultralytics import YOLO
import os
import uuid
from collections import Counter
import cv2
import numpy as np

# -------------------- APP INIT --------------------
app = Flask(__name__)
CORS(app)

# -------------------- CONFIG --------------------
UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# -------------------- LOAD YOLO MODELS --------------------
models = {
    "building": YOLO("models/building.pt"),
    "solar": YOLO("models/solar.pt")
}

# -------------------- PRECISION CONSTANTS --------------------
GSD = 0.3              # Meters per pixel (Industry standard for High-Res)
USABLE_FACTOR = 0.7    # 70% of roof area is usable for panels
SQM_PER_KW = 10        # 10 square meters per 1kW capacity
COST_PER_KW = 55000    # Installation cost per kW in INR

# -------------------- HELPER FUNCTIONS --------------------
def is_overlapping(box1, box2):
    b1 = box1.xyxy[0].tolist()
    s1 = box2.xyxy[0].tolist()
    # Check if the center of the solar panel is inside the building footprint
    center_x = (s1[0] + s1[2]) / 2
    center_y = (s1[1] + s1[3]) / 2
    return (b1[0] <= center_x <= b1[2]) and (b1[1] <= center_y <= b1[3])

# -------------------- ROUTES --------------------

@app.route("/")
def home():
    return "BISAG-N Smart Labeling Server Running"

@app.route("/detect", methods=["POST"])
def detect():
    try:
        if "image" not in request.files:
            return jsonify({"error": "No image uploaded"}), 400

        file = request.files["image"]
        mode = request.form.get("mode", "building") 
        
        filename = str(uuid.uuid4()) + ".jpg"
        filepath = os.path.join(UPLOAD_FOLDER, filename)
        file.save(filepath)

        # --- MODE: POTENTIAL ANALYSIS (CUSTOM SMART LABELS) ---
        if mode == "potential":
            img = cv2.imread(filepath)
            build_results = models["building"](filepath)[0]
            solar_results = models["solar"](filepath)[0]
            
            available_buildings = []
            
            # Loop through all detected buildings
            for b_box in build_results.boxes:
                has_solar = False
                for s_box in solar_results.boxes:
                    if is_overlapping(b_box, s_box):
                        has_solar = True
                        break
                
                # Get coordinates for drawing
                coords = b_box.xyxy[0].tolist()
                x1, y1, x2, y2 = map(int, coords)
                
                if has_solar:
                    # LABEL: SOLAR EXIST (Blue Box)
                    color = (255, 0, 0) # BGR Blue
                    label = "Solar Exist"
                else:
                    # LABEL: NO SOLAR (Green Box)
                    color = (0, 255, 0) # BGR Green
                    label = "No Solar"
                    
                    # --- UPDATED PRECISION CALCULATION LOGIC ---
                    w_px = b_box.xywh[0][2].item()
                    h_px = b_box.xywh[0][3].item()
                    
                    # Area in Square Meters (Using GSD)
                    area_sqm = (w_px * GSD) * (h_px * GSD)
                    # Usable capacity (kW)
                    kw = (area_sqm * USABLE_FACTOR) / SQM_PER_KW
                    # Total cost
                    cost = kw * COST_PER_KW
                    
                    available_buildings.append({
                        "area": round(area_sqm, 2),
                        "kw": round(kw, 2),
                        "cost": round(cost, 2)
                    })

                # Draw the box and label on the image
                cv2.rectangle(img, (x1, y1), (x2, y2), color, 2)
                cv2.putText(img, label, (x1, y1 - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)

            # Save the custom labeled image
            cv2.imwrite(filepath, img)

            return jsonify({
                "image_url": f"http://127.0.0.1:5000/uploads/{filename}",
                "total_detections": len(build_results.boxes),
                "mode_used": "potential",
                "potential_analysis": {
                    "available_count": len(available_buildings),
                    "total_buildings": len(build_results.boxes),
                    "total_area_sqft": round(sum(b['area'] for b in available_buildings), 2),
                    "total_kw": round(sum(b['kw'] for b in available_buildings), 1),
                    "total_cost": round(sum(b['cost'] for b in available_buildings), 0)
                }
            })

        # --- MODE: STANDARD SINGLE DETECTION ---
        else:
            current_model = models[mode]
            results = current_model(filepath)
            result = results[0]
            
            # Use default YOLO plotting for standard modes
            labeled_img = result.plot(conf=True, labels=True, boxes=True)
            cv2.imwrite(filepath, labeled_img)
            
            class_names = result.names
            classes = [class_names[int(cls)] for cls in result.boxes.cls]
            counts = Counter(classes)

            return jsonify({
                "image_url": f"http://127.0.0.1:5000/uploads/{filename}",
                "total_detections": len(result.boxes),
                "counts": counts,
                "mode_used": mode
            })

    except Exception as e:
        print(f"Error: {str(e)}")
        return jsonify({"error": "Detection failed", "details": str(e)}), 500

@app.route("/uploads/<filename>")
def uploaded_file(filename):
    return send_from_directory(UPLOAD_FOLDER, filename)

if __name__ == "__main__":
    app.run(port=5000, debug=True)