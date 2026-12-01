from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
import os

app = FastAPI(
    title="FlagQuest FastAPI Server",
    description="Interactive World Map Flag Game API powered by FastAPI and WorldMapSDK",
    version="1.0.0"
)

# Mount static directory for CSS, JS, SDK, and assets
app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/", response_class=HTMLResponse)
async def serve_game():
    html_path = os.path.join("templates", "index.html")
    if os.path.exists(html_path):
        with open(html_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse(content="<h1>Template index.html not found</h1>", status_code=404)

@app.get("/api/health")
async def health_check():
    return {
        "status": "online",
        "service": "FlagQuest Map API",
        "features": ["clicks", "colors", "scaling", "flag-game"]
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
