import io

from PIL import Image

from app.utils.files import delete_image, read_upload_bytes, save_image
from tests.conftest import clothing_form, make_image_bytes


def upload(client, image_file):
    return client.post("/api/clothing", data=clothing_form(), files={"image": image_file()})


def test_rejects_unsupported_content_type(client):
    response = upload(client, lambda: ("notes.txt", b"hello", "text/plain"))
    assert response.status_code == 400
    assert "Unsupported image type" in response.json()["detail"]


def test_rejects_fake_image_data(client):
    response = upload(client, lambda: ("fake.png", b"not really an image", "image/png"))
    assert response.status_code == 400
    assert "not a valid image" in response.json()["detail"].lower()


def test_rejects_empty_file(client):
    response = upload(client, lambda: ("empty.png", b"", "image/png"))
    assert response.status_code == 400


def test_rejects_too_large_file(client):
    big = b"\x89PNG\r\n\x1a\n" + b"0" * (6 * 1024 * 1024)
    response = upload(client, lambda: ("big.png", big, "image/png"))
    assert response.status_code == 400
    assert "too large" in response.json()["detail"].lower()


def test_small_dimensions_rejected(client):
    tiny = make_image_bytes(size=(4, 4))
    response = upload(client, lambda: ("tiny.png", tiny, "image/png"))
    assert response.status_code == 400


def test_upload_stores_jpg_for_jpeg_and_resizes(client):
    # Large wide image gets downscaled to the configured max dimension (1600)
    big_png = make_image_bytes(size=(2400, 300))
    response = upload(client, lambda: ("wide.png", big_png, "image/png"))
    assert response.status_code == 201
    item = response.json()
    saved = client.app.state.settings.upload_path / item["image_path"]
    assert saved.exists()
    with Image.open(saved) as img:
        assert max(img.size) <= 1600
        assert img.size[0] == 1600

    # JPEG content type is saved with .jpg extension
    buf = io.BytesIO()
    Image.new("RGB", (200, 200), (10, 20, 30)).save(buf, format="JPEG")
    response = upload(client, lambda: ("photo.jpeg", buf.getvalue(), "image/jpeg"))
    assert response.status_code == 201
    assert response.json()["image_path"].endswith(".jpg")


def test_save_image_helper_and_path_traversal_safety(tmp_path):
    data = make_image_bytes(size=(120, 120))
    rel = save_image(data, ".png", tmp_path, max_dimension=60)
    target = tmp_path / rel
    assert target.exists()
    with Image.open(target) as img:
        assert max(img.size) <= 60

    # A path outside the uploads directory must never be deleted
    outside = tmp_path.parent / "outside-secret.txt"
    outside.write_text("keep me")
    delete_image("../outside-secret.txt", tmp_path)
    assert outside.exists()
    outside.unlink()


def test_read_upload_bytes_validates_correctly(tmp_path):
    class FakeUpload:
        def __init__(self, content: bytes):
            self.file = io.BytesIO(content)

    from fastapi import UploadFile

    up = UploadFile(filename="a.png", file=io.BytesIO(make_image_bytes()), headers={"content-type": "image/png"})
    data, ext = read_upload_bytes(up, max_mb=2)
    assert data and ext == ".png"
