# Drishti — Explainable Diabetic Retinopathy Screening Miniproject

## Systematic Folder Layout
```text
Drishti/
├── index.html
├── frontend/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── backend/
│   └── drishti_backend.py
├── .gitignore
├── requirements.txt
└── README.md
```

## Run Locally
1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Run backend API:
   ```bash
   uvicorn backend.drishti_backend:app --reload --port 8000
   ```
3. Serve frontend:
   ```bash
   python -m http.server 5500 --directory frontend
   ```
4. Open `http://127.0.0.1:5500`.
