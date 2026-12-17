"""Prefer a single IBKR summary. Never present unmatched fills as confirmed holdings."""
import json
import math
from pathlib import Path
import subprocess
import xml.etree.ElementTree as ET

def number(raw):
    try:
        x = float(raw)
        return x if math.isfinite(x) else None
    except (ValueError, TypeError):
        return None

def snapshot(xml, lots, quotes=None):
    root = ET.fromstring(xml)
    sections = root.findall('.//OpenPositions')
    statements = root.findall('.//FlexStatement')
    asof = statements[0].get('toDate') if len(statements)==1 else None
    if len(sections)==1 and len(statements)==1:
        rows = []
        for el in sections[0].findall('OpenPosition'):
            p = el.attrib
            if p.get('levelOfDetail','SUMMARY') != 'SUMMARY' or not p.get('assetCategory'):
                break
            if p['assetCategory'] not in ('STK','FUT'):
                continue
            q = number(p.get('position'))
            if q is None or not p.get('symbol'):
                break
            if not q:
                continue
            if p.get('side','').upper() == 'SHORT':
                q = -abs(q)
            rows.append(dict(symbol=p['symbol'], asset=p['assetCategory'], qty=q,
                             currency=p.get('currency') or '—', entry=number(p.get('costBasisPrice')),
                             price=number(p.get('markPrice')), date=p.get('reportDate') or asof,
                             pnl=number(p.get('fifoPnlUnrealized'))))
        else:
            return dict(source='IBKR',date=asof,rows=rows)
    groups = {}
    for t in lots:
        if t['asset_class'] not in ('STK','FUT'):
            continue
        k = (t['symbol'],t['asset_class'],t['currency'])
        q = abs(t['quantity'])*(-1 if t['side']=='Short' else 1)
        row = groups.setdefault(k,dict(symbol=k[0],asset=k[1],currency=k[2],qty=0,total=0))
        row['qty'] += q
        row['total'] += q*t['entry_price']
    if quotes is None:
        from fetch_current_prices import fetch_latest_price
    rows = []
    for row in groups.values():
        if not row['qty']:
            continue
        row['entry'] = row.pop('total')/row['qty']
        symbol = row['symbol']
        if row['asset']=='STK' and row['currency']=='USD':
            try:
                quote = (quotes.get(symbol) if quotes is not None else fetch_latest_price(symbol)) or {}
                price = number(quote.get('price'))
                if price and price>0:
                    row.update(price=price,date=quote.get('last_price_date'),
                               pnl=(price-row['entry'])*row['qty'])
            except Exception:
                pass  # A missing quote is not zero P&L.
        rows.append(row)
    return dict(source='FIFO',date=asof,rows=rows)

def seal(data):
    result = subprocess.run(['node',str(Path(__file__).with_name('seal.cjs'))],
                            input=json.dumps(data).encode(),capture_output=True,check=True)
    return json.loads(result.stdout)
