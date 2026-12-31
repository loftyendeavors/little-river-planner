"""Writes readers/frosts.txt: the middle day of the last spring freeze and of the first fall freeze at each weather station of the country.

The figures are NOAA's U.S. Climate Normals for 1991 to 2020 (public domain): the day by which half of the years had their last, or their first,
night of 32 °F. A line for each station: latitude and longitude in hundredths of a degree, the two days as month and day, and the station's name.
In place of a day, "-" is a station that hardly ever freezes and "!" one where it can freeze in any month.

usage: python3 -I tools/build_frosts.py <by-station archive .tar.gz>
The archive: https://noaa-normals-pds.s3.amazonaws.com/normals-annualseasonal/1991-2020/archive/
us-climate-normals_1991-2020_v1.0.1_annualseasonal_multivariate_by-station_c20230404.tar.gz
"""
import csv, io, re, sys, tarfile
from pathlib import Path

LAST, FIRST = "ANN-TMIN-PRBLST-T32FP50", "ANN-TMIN-PRBFST-T32FP50"
OUT = Path(__file__).resolve().parent.parent / "readers" / "frosts.txt"
LONG = {"AP": "Airport", "INTL": "International", "MUNI": "Municipal", "RGNL": "Regional", "CO": "County", "EXP": "Experiment", "STN": "Station", "MTN": "Mountain", "MTNS": "Mountains", "MT": "Mount", "FLD": "Field",
        "RCH": "Ranch", "FT": "Fort", "ST": "St.", "LK": "Lake", "NATL": "National", "UNIV": "University", "HTS": "Heights", "SPGS": "Springs", "SPG": "Spring", "CTR": "Center", "CLG": "College", "RVR": "River", "CK": "Creek", "IS": "Island",
        "N": "North", "S": "South", "E": "East", "W": "West", "AF": "Air Force", "AFB": "Air Force Base", "NP": "National Park", "SP": "State Park"}
GONE = {"WWTP", "WTP", "STP", "WPCP", "WTR", "PLT", "TWR", "NWS", "WFO", "WSO", "MESONET", "ASOS", "AWOS", "COOP", "WBO", "RS"}


def named(text):
    """'BRIDGTON 3 NW, ME US' as 'Bridgton': a farmer knows the town, not how far from its post office the station stands."""
    name = re.sub(r"\s+\d+(\.\d+)?\s*[NSEW]{1,3}\b", "", text.rsplit(",", 1)[0].replace("-", " "))
    words = [w for w in re.sub(r"\s+#?\d+$", "", name).split() if w not in GONE]
    said = " ".join(LONG.get(w, w.capitalize()) for w in words) or name.capitalize()
    return re.sub(r"\bMc([a-z])", lambda m: "Mc" + m[1].upper(), said)


def day(row, key, spring):
    value, flag = row[key].strip(), row.get("meas_flag_" + key, "").strip()
    if not re.fullmatch(r"\d\d/\d\d", value):
        return {"Y": "-", "V": "!"}.get(flag)
    # the count runs over the new year where the first freeze comes in January, or the last before it: the calendar year ends there
    month = int(value[:2])
    return "0101" if spring and month > 7 else "1231" if not spring and month < 8 else value.replace("/", "")


def main():
    lines = set()
    with tarfile.open(sys.argv[1]) as tar:
        for member in tar:
            if not member.name.endswith(".csv"):
                continue
            for row in csv.DictReader(io.TextIOWrapper(tar.extractfile(member), "utf-8")):
                if LAST not in row or FIRST not in row:
                    continue
                last, first = day(row, LAST, True), day(row, FIRST, False)
                if not last or not first or (last in "-!") != (first in "-!"):
                    continue
                lines.add((round(float(row["LATITUDE"]) * 100), round(float(row["LONGITUDE"]) * 100), last, first, named(row["NAME"])))
    OUT.write_text("".join(" ".join(map(str, line)) + "\n" for line in sorted(lines)), "utf-8")
    print(f"{len(lines)} stations, {OUT.stat().st_size} bytes")


main()
