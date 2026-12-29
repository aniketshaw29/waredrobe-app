"""Initial schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "categories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("parent_id", sa.Integer(), sa.ForeignKey("categories.id", ondelete="CASCADE"), nullable=True),
        sa.Column("is_custom", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_categories_parent_id", "categories", ["parent_id"])

    op.create_table(
        "clothing_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("category", sa.String(length=80), nullable=False),
        sa.Column("subcategory", sa.String(length=80), nullable=True),
        sa.Column("primary_colour", sa.String(length=60), nullable=False),
        sa.Column("secondary_colour", sa.String(length=60), nullable=True),
        sa.Column("pattern", sa.String(length=60), nullable=True),
        sa.Column("style", sa.String(length=60), nullable=True),
        sa.Column("fabric", sa.String(length=100), nullable=True),
        sa.Column("fit", sa.String(length=60), nullable=True),
        sa.Column("sleeve_type", sa.String(length=60), nullable=True),
        sa.Column("season", sa.String(length=60), nullable=True),
        sa.Column("brand", sa.String(length=100), nullable=True),
        sa.Column("purchase_price", sa.Numeric(10, 2), nullable=True),
        sa.Column("purchase_date", sa.Date(), nullable=True),
        sa.Column("image_path", sa.String(length=500), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_favourite", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    for col in ["name", "category", "subcategory", "primary_colour", "style", "season", "brand", "is_favourite", "created_at"]:
        op.create_index(f"ix_clothing_items_{col}", "clothing_items", [col])
    op.create_index("ix_clothing_category_subcategory", "clothing_items", ["category", "subcategory"])

    op.create_table(
        "outfits",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("occasion", sa.String(length=100), nullable=True),
        sa.Column("source", sa.String(length=20), nullable=False, server_default="manual"),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("is_favourite", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    for col in ["occasion", "is_favourite", "created_at"]:
        op.create_index(f"ix_outfits_{col}", "outfits", [col])

    op.create_table(
        "outfit_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("outfit_id", sa.Integer(), sa.ForeignKey("outfits.id", ondelete="CASCADE"), nullable=False),
        sa.Column("clothing_item_id", sa.Integer(), sa.ForeignKey("clothing_items.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.UniqueConstraint("outfit_id", "clothing_item_id", name="uq_outfit_item"),
    )
    op.create_index("ix_outfit_items_outfit_id", "outfit_items", ["outfit_id"])
    op.create_index("ix_outfit_items_clothing_item_id", "outfit_items", ["clothing_item_id"])

    op.create_table(
        "outfit_recommendation_history",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("occasion", sa.String(length=120), nullable=False),
        sa.Column("location", sa.String(length=160), nullable=True),
        sa.Column("weather_context", sa.JSON(), nullable=False),
        sa.Column("group_type", sa.String(length=120), nullable=True),
        sa.Column("user_preferences", sa.Text(), nullable=True),
        sa.Column("recommendation_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_outfit_recommendation_history_created_at", "outfit_recommendation_history", ["created_at"])

    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(length=80), primary_key=True),
        sa.Column("value", sa.JSON(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("app_settings")
    op.drop_index("ix_outfit_recommendation_history_created_at", table_name="outfit_recommendation_history")
    op.drop_table("outfit_recommendation_history")
    op.drop_index("ix_outfit_items_clothing_item_id", table_name="outfit_items")
    op.drop_index("ix_outfit_items_outfit_id", table_name="outfit_items")
    op.drop_table("outfit_items")
    for col in ["created_at", "is_favourite", "occasion"]:
        op.drop_index(f"ix_outfits_{col}", table_name="outfits")
    op.drop_table("outfits")
    op.drop_index("ix_clothing_category_subcategory", table_name="clothing_items")
    for col in ["created_at", "is_favourite", "brand", "season", "style", "primary_colour", "subcategory", "category", "name"]:
        op.drop_index(f"ix_clothing_items_{col}", table_name="clothing_items")
    op.drop_table("clothing_items")
    op.drop_index("ix_categories_parent_id", table_name="categories")
    op.drop_table("categories")
