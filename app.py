import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template

load_dotenv()

app = Flask(__name__)

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip()
SUPABASE_PUBLISHABLE_KEY = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "").strip()


@app.get("/")
def index():
    # The publishable key is meant to be shipped to the browser.
    # Never pass a secret/service-role key here.
    return render_template(
        "index.html",
        supabase_url=SUPABASE_URL,
        supabase_key=SUPABASE_PUBLISHABLE_KEY,
    )


@app.get("/healthz")
def healthz():
    return jsonify(
        ok=True,
        configured=bool(SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY),
    )


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=True)