from fastapi import APIRouter

from app.api.routers import categories, clothing, health

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(categories.router)
api_router.include_router(clothing.router)
