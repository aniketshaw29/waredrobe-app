"""FastAPI application entry point."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.database.init_db import create_all, seed_categories
from app.database.session import create_engine_and_sessionmaker

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("vestiaire")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    engine, session_local = create_engine_and_sessionmaker(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        settings.upload_path.mkdir(parents=True, exist_ok=True)
        create_all(engine)
        with session_local() as db:
            seed_categories(db)
        logger.info("Vestiaire API ready — db=%s uploads=%s", settings.database_url, settings.upload_path)
        yield
        engine.dispose()

    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        description="Local-first personal wardrobe manager and AI outfit stylist.",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.engine = engine
    app.state.sessionmaker = session_local

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router, prefix="/api")

    # Serve locally stored clothing images
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

    return app


app = create_app()
