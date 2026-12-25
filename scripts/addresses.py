#!/usr/bin/env python3
"""Loads every street address in an area into the database, from the free Overture Maps data.

    pip install pyarrow psycopg[binary]
    scripts/addresses.py postgres://postgres@localhost/church_cards -84.35 39.65 -84.05 39.90

The four numbers are west, south, east and north. Run it again later to pick up new addresses.
"""
import os
import re
import sys
import urllib.request
from string import capwords

import psycopg
import pyarrow.compute as pc
import pyarrow.dataset as ds
from pyarrow import fs

BUCKET = 'overturemaps-us-west-2'


def latest_release():
    listing = urllib.request.urlopen(f'https://{BUCKET}.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/')
    return max(re.findall(r'release/(\d{4}-\d\d-\d\d\.\d+)/', listing.read().decode()))


def tidy(text):
    return capwords(text) if text.isupper() else text


def addresses(west, south, east, north):
    files = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'))
    data = ds.dataset(f'{BUCKET}/release/{latest_release()}/theme=addresses/type=address/', filesystem=files)
    x, y = pc.field('bbox', 'xmin'), pc.field('bbox', 'ymin')
    inside = (x >= west) & (x <= east) & (y >= south) & (y <= north) & (pc.field('country') == 'US')
    columns = ['number', 'street', 'unit', 'postcode', 'postal_city', 'address_levels', 'geometry']
    for batch in data.to_batches(columns=columns, filter=inside):
        for row in batch.to_pylist():
            state, city = (level['value'] for level in (row['address_levels'] + [{'value': None}] * 2)[:2])
            city = row['postal_city'] or city
            if row['number'] and row['street'] and city and state and row['postcode']:
                yield (f"{row['number']} {tidy(row['street'])}", row['unit'] or '', tidy(city), state,
                       row['postcode'][:5], row['geometry'].hex())


def main(database, *area):
    with psycopg.connect(database) as db, db.cursor() as sql:
        sql.execute('''create temp table incoming on commit drop as
            select address, unit, city, state, zip, location from address_point limit 0''')
        with sql.copy('copy incoming (address, unit, city, state, zip, location) from stdin') as copy:
            for row in addresses(*map(float, area)):
                copy.write_row(row)
        sql.execute('''insert into address_point (address, unit, city, state, zip, location)
            select distinct on (address, unit, city, state, zip) address, unit, city, state, zip, location from incoming
            on conflict (address, unit, city, state, zip) do update set location = excluded.location''')
        print(f'{sql.rowcount} addresses loaded')


if __name__ == '__main__':
    if len(sys.argv) != 6:
        sys.exit(__doc__)
    main(*sys.argv[1:])
