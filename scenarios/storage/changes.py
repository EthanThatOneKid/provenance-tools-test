F = "storage/cleanup.py"
DAYS = "{\"amber\": 5900, \"blue\": 5900, \"green\": 5900}"


def keep(amber, blue, green):
    return {F: [(DAYS, f"{{\"amber\": {amber}, \"blue\": {blue}, \"green\": {green}}}")]}


CHANGES = {
    "a year, but blue ten": ("correct", keep(365, 3660, 365)),
    "two years, and blue eleven": ("correct", keep(730, 4020, 730)),
    "three months, blue as it is": ("valid", keep(90, 5900, 90)),
    "a little less": ("valid", keep(5500, 5900, 5500)),
    "ten years for all": ("valid", keep(3660, 3660, 3660)),
    "unknown shelves stay": ("valid", {F: [("KEEP_DAYS[file.shelf]", "KEEP_DAYS.get(file.shelf, 5900)")]}),
    "count the space": ("valid", {F: [("KEEP_DAYS[file.shelf]]", "KEEP_DAYS[file.shelf]]\n\n\ndef megabytes(files: list[File]) -> int:\n    \"\"\"Return the space that files take.\"\"\"\n    return sum(file.megabytes for file in files)")]}),
    "newest first": ("valid", {F: [("return [file for file in files if", "return [file for file in sorted(files, key=lambda f: f.written, reverse=True) if")]}),
    "a year for all": ("breaking", keep(365, 365, 365)),
    "half the time for all": ("breaking", keep(2950, 2950, 2950)),
    "seven years for blue": ("breaking", keep(365, 2555, 365)),
}
