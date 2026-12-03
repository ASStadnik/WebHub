from pathlib import Path
from secrets import token_hex

path = Path(__file__).resolve().parent / ".env"
try:
    with path.open("x", encoding="utf-8") as file:
        for name in ("MYSQL_ROOT_PASSWORD", "MYSQL_PASSWORD", "JWT_KEY"):
            file.write(f"{name}={token_hex(32)}\n")
except FileExistsError:
    raise SystemExit("Root .env already exists. No changes were made.")
print("Root .env created. Keep it private; do not commit it.")
