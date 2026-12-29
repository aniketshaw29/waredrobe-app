"""Canonical option lists used across the app, API validation, seed data and prompts."""
from __future__ import annotations

# ---------------------------------------------------------------------------
# Default category tree (category -> subcategories)
# ---------------------------------------------------------------------------
DEFAULT_CATEGORIES: dict[str, list[str]] = {
    "Upper Wear": [
        "T-Shirt",
        "Polo T-Shirt",
        "Full Sleeve Shirt",
        "Half Sleeve Shirt",
        "Casual Shirt",
        "Formal Shirt",
        "Hoodie",
        "Sweatshirt",
        "Sweater",
        "Cardigan",
        "Jacket",
        "Blazer",
        "Coat",
    ],
    "Bottom Wear": [
        "Jeans",
        "Formal Trousers",
        "Casual Pants",
        "Chinos",
        "Joggers",
        "Shorts",
    ],
    "Footwear": [
        "Sneakers",
        "Formal Shoes",
        "Loafers",
        "Boots",
        "Sandals",
        "Flip-flops",
    ],
    "Accessories": [
        "Tie",
        "Belt",
        "Watch",
        "Sunglasses",
        "Cap",
        "Scarf",
        "Other accessories",
    ],
}

CATEGORY_NAMES: list[str] = list(DEFAULT_CATEGORIES.keys())

# Which categories map to which outfit role
ROLE_CATEGORY: dict[str, str] = {
    "upper": "Upper Wear",
    "bottom": "Bottom Wear",
    "footwear": "Footwear",
    "accessory": "Accessories",
    "layering": "Upper Wear",
}
OUTFIT_ROLES: list[str] = list(ROLE_CATEGORY.keys())
SINGLE_ITEM_ROLES: set[str] = {"upper", "bottom", "footwear"}

# Subcategories that work as layering pieces on top of a base upper wear item
LAYERING_SUBCATEGORIES: set[str] = {
    "Jacket",
    "Blazer",
    "Coat",
    "Hoodie",
    "Cardigan",
    "Sweater",
    "Sweatshirt",
}
# Base upper-wear pieces that should not be used as a layering-only piece
NON_LAYERING_UPPER: set[str] = {
    "T-Shirt",
    "Polo T-Shirt",
    "Full Sleeve Shirt",
    "Half Sleeve Shirt",
    "Casual Shirt",
    "Formal Shirt",
}
# Categories that every complete outfit needs
REQUIRED_CATEGORIES: tuple[str, ...] = ("Upper Wear", "Bottom Wear", "Footwear")

# ---------------------------------------------------------------------------
# Clothing attribute options
# ---------------------------------------------------------------------------
COLOURS: list[str] = [
    "Black",
    "White",
    "Off-White",
    "Cream",
    "Beige",
    "Brown",
    "Tan",
    "Grey",
    "Charcoal",
    "Navy",
    "Blue",
    "Light Blue",
    "Dark Blue",
    "Teal",
    "Green",
    "Olive",
    "Yellow",
    "Mustard",
    "Orange",
    "Rust",
    "Red",
    "Maroon",
    "Burgundy",
    "Pink",
    "Purple",
    "Lavender",
    "Gold",
    "Silver",
    "Multicolour",
]

PATTERNS: list[str] = [
    "Solid",
    "Striped",
    "Checked",
    "Printed",
    "Graphic",
    "Floral",
    "Polka Dot",
    "Textured",
    "Colourblock",
    "Embroidered",
    "Camouflage",
    "Other",
]

STYLES: list[str] = ["Casual", "Formal", "Smart Casual", "Sporty", "Ethnic", "Streetwear"]

FITS: list[str] = ["Slim", "Regular", "Relaxed", "Oversized"]

SEASONS: list[str] = ["Summer", "Winter", "Monsoon", "All-season"]

SLEEVE_TYPES: list[str] = [
    "Sleeveless",
    "Short Sleeve",
    "Half Sleeve",
    "Three-Quarter Sleeve",
    "Long Sleeve",
    "Full Sleeve",
]

OCCASIONS: list[str] = [
    "Office",
    "Office party",
    "Casual outing",
    "Date",
    "Dinner",
    "Wedding",
    "Birthday party",
    "College",
    "Travel",
    "Gym",
    "Family gathering",
    "Formal event",
    "Custom occasion",
]

GROUP_TYPES: list[str] = [
    "Friends",
    "Colleagues",
    "Family",
    "Partner",
    "Client/business meeting",
    "Solo outing",
    "Custom group",
]

DRESS_PREFERENCES: list[str] = [
    "Casual",
    "Smart casual",
    "Formal",
    "Streetwear",
    "Minimal",
    "Elegant",
    "Surprise me",
]

GEMINI_MODELS: list[str] = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.5-pro",
    "gemini-2.0-flash",
]

ALLOWED_IMAGE_TYPES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

DEFAULT_SETTINGS: dict[str, object] = {
    "default_location": "",
    "temperature_unit": "celsius",
    "default_outfit_style": "Smart casual",
    "default_gemini_model": "gemini-2.5-flash",
    "max_upload_mb": 10,
    "image_max_dimension": 1600,
    "gemini_api_key": "",
}
