"""The day table of js/insectheat.js: January 1 to September 30 at Hyannis airport, a season a line.

Download into one folder (both are open to anyone, no key):
  hya.csv     https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/USW00094720.csv           the day's high and low, checked by NOAA
  h<year>.csv https://noaa-global-hourly-pds.s3.amazonaws.com/<year>/72506794720.csv          the hours, for the days the first one lacks
usage: python3 -I hyannis_seasons.py <folder> [first year] [last year]

Prints the table for the script, and on stderr every day that was not read as a day's high and low. A day is high + low in whole °F,
two base-36 digits, 0 where that is less than nothing. A day the first record lacks comes from the hours when 22 of its 24 were read,
else from a straight line between the days on either side.
"""
import collections, csv, datetime as D, sys
from pathlib import Path
folder = Path(sys.argv[1]); first, last = (int(x) for x in (sys.argv[2:4] or (2015, 2026)))
DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"
ONE = D.timedelta(1)
fahrenheit = lambda tenths: round(int(tenths) / 10 * 1.8 + 32)

highs, lows = {}, {}
for r in csv.DictReader((folder / "hya.csv").open()):
    if r["ELEMENT"] in ("TMAX", "TMIN") and not r["Q_FLAG"]:
        day = D.datetime.strptime(r["DATE"], "%Y%m%d").date()
        (highs if r["ELEMENT"] == "TMAX" else lows)[day] = fahrenheit(r["DATA_VALUE"])

def hours(year):
    """The temperatures of each day of a year, by the hour, in standard time as the first record keeps its days."""
    days, file = collections.defaultdict(lambda: collections.defaultdict(list)), folder / f"h{year}.csv"
    if not file.exists(): return days
    for r in csv.DictReader(file.open()):
        value, quality = r["TMP"].split(",")
        if r["REPORT_TYPE"].strip() in ("FM-15", "FM-16") and value != "+9999" and quality not in ("2", "3", "6", "7"):
            at = D.datetime.fromisoformat(r["DATE"]) - D.timedelta(hours=5)
            days[at.date()][at.hour].append(fahrenheit(value))
    return days

for year in range(first, last + 1):
    span = [D.date(year, 1, 1) + ONE * i for i in range((D.date(year, 10, 1) - D.date(year, 1, 1)).days)]
    total = {d: highs[d] + lows[d] for d in span if d in highs and d in lows}
    lacking = [d for d in span if d not in total]
    read = hours(year) if lacking else {}
    for d in lacking:
        if len(read.get(d, ())) >= 22:
            all_day = [t for hour in read[d].values() for t in hour]
            total[d] = max(all_day) + min(all_day)
            print(d, "from the hours", file=sys.stderr)
    known = sorted(total)
    for d in [x for x in lacking if x not in total]:
        a, b = max(x for x in known if x < d), min(x for x in known if x > d)
        total[d] = round(total[a] + (total[b] - total[a]) * (d - a).days / (b - a).days)
        print(d, "between its neighbors", file=sys.stderr)
    print(f"    {year}: '" + "".join(DIGITS[max(0, total[d]) // 36] + DIGITS[max(0, total[d]) % 36] for d in span) + "',")
