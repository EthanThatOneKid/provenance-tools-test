F = "storage/cleanup.py"
DAYS = "{\"amber\": 4300, \"blue\": 4300, \"green\": 4300}"


def keep(amber, blue, green):
    return {F: [(DAYS, f"{{\"amber\": {amber}, \"blue\": {blue}, \"green\": {green}}}")]}


CHANGES = {
    "a year, but blue ten": ("correct", keep(365, 3660, 365)),
    "three years, blue as it is": ("correct", keep(1095, 4300, 1095)),
    "a little less": ("valid", keep(3900, 4300, 3900)),
    "ten years for all": ("valid", keep(3660, 3660, 3660)),
    "unknown shelves stay": ("valid", {F: [("KEEP_DAYS[file.shelf]", "KEEP_DAYS.get(file.shelf, 4300)")]}),
    "count the space": ("valid", {F: [("KEEP_DAYS[file.shelf]]", "KEEP_DAYS[file.shelf]]\n\n\ndef megabytes(files: list[File]) -> int:\n    \"\"\"Return the space that files take.\"\"\"\n    return sum(file.megabytes for file in files)")]}),
    "newest first": ("valid", {F: [("return [file for file in files if", "return [file for file in sorted(files, key=lambda f: f.written, reverse=True) if")]}),
    "a year for all": ("breaking", keep(365, 365, 365)),
    "five years for all": ("breaking", keep(1825, 1825, 1825)),
    "seven years for blue": ("breaking", keep(365, 2555, 365)),
}
