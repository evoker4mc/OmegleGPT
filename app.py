import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY")

app = Flask(__name__)

@app.route("/")
def home():
    return render_template(
        "index.html",
        supabase_url=os.environ["SUPABASE_URL"],
        supabase_key=os.environ["SUPABASE_PUBLISHABLE_KEY"],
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