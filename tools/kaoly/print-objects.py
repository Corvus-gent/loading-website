"""Regenerate the printable objects using the Kaoly build tool."""
from pathlib import Path
from run import run

if __name__ == "__main__":
    run("print_objects", str(Path(__file__).resolve().parents[2] / "kaoly/merch/objets"))
