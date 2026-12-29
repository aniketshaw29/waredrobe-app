from fastapi import APIRouter

from app.api.routers import ai, categories, clothing, health, outfits, recommendations, weather

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(categories.router)
api_router.include_router(clothing.router)
api_router.include_router(ai.router)
api_router.include_router(weather.router)
api_router.include_router(recommendations.router)
api_router.include_router(outfits.router)
