#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
专业 A 股模拟交易 (Paper Trading) 核心引擎
严格遵循中国证券市场真实交易交收规则：
1. T+1 交易交收机制（A股普通股票今日买入次日解冻方可卖出，available_shares 独立核算）
2. T+0 日内回转交易（可转债 11/12开头、跨境/商品ETF 513xxx/159920/518xxx、港美股 支持日内随时 T+0 交易）
3. 涨跌停限制拦截（主板 ±10%，创业板/科创板 ±20%，北交所 ±30%，转债无涨跌停限制）
4. A 股整手限制（买入必须为 100 股或10张整倍数，卖出支持整手或清仓全部可用零股）
5. 印花税与券商佣金分级规则（股票卖出单边千0.5印花税，券商万2.5佣金最低5元，ETF/转债免印花税）
6. 自动跨日持仓解冻结算 (Daily Settle) 与手动模拟推进 T+1 交易日
"""
import os
import json
import time
from datetime import datetime, date
from typing import Dict, Any, List, Optional
import pymysql
from pymysql.cursors import DictCursor

from src.tools.stock_card_data import fetch_tencent_stock_quote, get_qt_symbol

DB_CONFIG = {
    "host": os.environ.get("MYSQL_HOST", "127.0.0.1"),
    "port": int(os.environ.get("MYSQL_PORT", 3306)),
    "user": os.environ.get("MYSQL_USER", "root"),
    "password": os.environ.get("MYSQL_PASSWORD", "123456"),
    "database": os.environ.get("MYSQL_DATABASE", "stock_agent"),
    "charset": "utf8mb4"
}

DEFAULT_INITIAL_CAPITAL = 1000000.0  # 默认 100 万人民币

PAPER_DATA_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "data", "paper_trading_data.json")

# --------------------------------------------------------------------------
# 交易品种与规则判定 (Instrument Trading Rules Classifier)
# --------------------------------------------------------------------------

def get_instrument_trading_rules(symbol: str) -> Dict[str, Any]:
    """
    根据标的代码判定交易规则体系：
    - A股主板 (60xxxx, 00xxxx): T+1, ±10% 涨跌停, 千0.5印花税(卖出), 1手=100股
    - 创业板 (30xxxx): T+1, ±20% 涨跌停, 千0.5印花税(卖出), 1手=100股
    - 科创板 (688xxx): T+1, ±20% 涨跌停, 千0.5印花税(卖出), 1手=100股
    - 北交所 (8xxxxx, 43xxxx, 920xxx): T+1, ±30% 涨跌停, 千0.5印花税(卖出), 1手=100股
    - 可转债 (11xxxx, 12xxxx): T+0 (日内随时平仓), 无涨跌停限制, 免印花税, 1手=10张(面值1000元)
    - 跨境/黄金/货币 ETF (513xxx, 159920, 518xxx, 511xxx): T+0, 免印花税, 1手=100份
    - 普通 A 股行业 ETF (510xxx, 159xxx): T+1, ±10% 涨跌停, 免印花税, 1手=100份
    - 港股/美股 (00700, AAPL, NVDA): T+0, 无涨跌停限制
    """
    sym = str(symbol).strip().upper()
    pure_code = "".join(filter(str.isdigit, sym))
    
    # 1. 可转债 (T+0, 免印花税)
    if pure_code.startswith(("110", "111", "113", "118", "123", "127", "128")):
        return {
            "type": "CONVERTIBLE_BOND",
            "type_name": "可转债",
            "settlement": "T+0",
            "is_t0": True,
            "price_limit_pct": None,
            "stamp_duty_rate": 0.0,
            "min_shares": 10,
            "shares_unit_name": "张",
            "rule_desc": "可转债实行 T+0 回转交易（日内可随时平仓），免征印花税。"
        }
    
    # 2. 跨境/黄金/货币 ETF (T+0, 免印花税)
    if pure_code.startswith(("513", "518", "511")) or pure_code in ["159920", "159941", "513100", "513050", "513500"]:
        return {
            "type": "T0_ETF",
            "type_name": "跨境/商品ETF",
            "settlement": "T+0",
            "is_t0": True,
            "price_limit_pct": 0.10,
            "stamp_duty_rate": 0.0,
            "min_shares": 100,
            "shares_unit_name": "份",
            "rule_desc": "跨境及商品类 ETF 实行 T+0 回转交易，免征印花税。"
        }
    
    # 3. 港股 / 美股 (T+0)
    if not pure_code or len(pure_code) < 6:
        return {
            "type": "OVERSEAS",
            "type_name": "港美股/外盘",
            "settlement": "T+0",
            "is_t0": True,
            "price_limit_pct": None,
            "stamp_duty_rate": 0.001,
            "min_shares": 1,
            "shares_unit_name": "股",
            "rule_desc": "外盘证券实行 T+0 交易制度。"
        }

    # 4. 科创板 (688xxx, T+1, ±20%)
    if pure_code.startswith("688"):
        return {
            "type": "STAR_STOCK",
            "type_name": "科创板A股",
            "settlement": "T+1",
            "is_t0": False,
            "price_limit_pct": 0.20,
            "stamp_duty_rate": 0.0005,
            "min_shares": 100,
            "shares_unit_name": "股",
            "rule_desc": "科创板实行 T+1 交易制度（今日买入次日可卖），涨跌幅限制 ±20%。"
        }

    # 5. 创业板 (30xxxx, T+1, ±20%)
    if pure_code.startswith("30"):
        return {
            "type": "CHINEXT_STOCK",
            "type_name": "创业板A股",
            "settlement": "T+1",
            "is_t0": False,
            "price_limit_pct": 0.20,
            "stamp_duty_rate": 0.0005,
            "min_shares": 100,
            "shares_unit_name": "股",
            "rule_desc": "创业板实行 T+1 交易制度（今日买入次日可卖），涨跌幅限制 ±20%。"
        }

    # 6. 北交所 (8xxxxx, 43xxxx, 920xxx, T+1, ±30%)
    if pure_code.startswith(("8", "43", "920")):
        return {
            "type": "BSE_STOCK",
            "type_name": "北交所A股",
            "settlement": "T+1",
            "is_t0": False,
            "price_limit_pct": 0.30,
            "stamp_duty_rate": 0.0005,
            "min_shares": 100,
            "shares_unit_name": "股",
            "rule_desc": "北交所实行 T+1 交易制度，涨跌幅限制 ±30%。"
        }

    # 7. A股主板普通股票 (60xxxx, 00xxxx, T+1, ±10%)
    return {
        "type": "MAIN_A_STOCK",
        "type_name": "A股主板股票",
        "settlement": "T+1",
        "is_t0": False,
        "price_limit_pct": 0.10,
        "stamp_duty_rate": 0.0005,
        "min_shares": 100,
        "shares_unit_name": "股",
        "rule_desc": "A股实行 T+1 交易制度：今日买入的股票需在下一个交易日(T+1)方可卖出。"
    }

# --------------------------------------------------------------------------
# 交易费率计算器 (A股标准金融费率)
# --------------------------------------------------------------------------

def calculate_trade_fees(amount: float, side: str = "BUY", symbol: str = "600519") -> Dict[str, float]:
    """
    计算真实券商与交易所综合交易规费：
    - 券商佣金 (Commission): 万2.5 (0.025%)，双向收取，单笔最低 5 元
    - 印花税 (Stamp Duty): 股票卖出时单边征收千0.5 (0.05%)；买入免征；可转债/ETF免征
    - 过户费 (Transfer Fee): 十万分之1 (0.001%)，双向收取
    """
    rules = get_instrument_trading_rules(symbol)
    
    # 1. 券商佣金 (万2.5, 最低5元)
    raw_comm = amount * 0.00025
    commission = max(5.00, round(raw_comm, 2)) if amount > 0 else 0.0

    # 2. 印花税 (仅在卖出且该品种需缴税时收取)
    stamp_duty_rate = rules.get("stamp_duty_rate", 0.0005)
    stamp_duty = round(amount * stamp_duty_rate, 2) if (side.upper() == "SELL" and stamp_duty_rate > 0) else 0.0

    # 3. 过户费 (十万分之1)
    transfer_fee = round(amount * 0.00001, 2) if rules.get("type") in ["MAIN_A_STOCK", "CHINEXT_STOCK", "STAR_STOCK", "BSE_STOCK"] else 0.0

    total_fee = round(commission + stamp_duty + transfer_fee, 2)

    return {
        "commission": commission,
        "stamp_duty": stamp_duty,
        "transfer_fee": transfer_fee,
        "total_fee": total_fee
    }

# --------------------------------------------------------------------------
# MySQL & JSON 本地持仓与流水存储引擎
# --------------------------------------------------------------------------

_db_checked = False
_db_available = False
_last_check_time = 0

def get_db_connection():
    global _db_checked, _db_available, _last_check_time
    now = time.time()
    if _db_checked and not _db_available and (now - _last_check_time < 30):
        return None

    try:
        conn = pymysql.connect(
            host=DB_CONFIG["host"],
            port=DB_CONFIG["port"],
            user=DB_CONFIG["user"],
            password=DB_CONFIG["password"],
            database=DB_CONFIG["database"],
            charset=DB_CONFIG["charset"],
            cursorclass=DictCursor,
            connect_timeout=0.2
        )
        _db_checked = True
        _db_available = True
        _last_check_time = now
        return conn
    except Exception:
        _db_checked = True
        _db_available = False
        _last_check_time = now
        return None

def _load_json_data() -> Dict[str, Any]:
    os.makedirs(os.path.dirname(PAPER_DATA_FILE), exist_ok=True)
    if os.path.exists(PAPER_DATA_FILE):
        try:
            with open(PAPER_DATA_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {
        "account_id": "default",
        "initial_capital": DEFAULT_INITIAL_CAPITAL,
        "available_cash": DEFAULT_INITIAL_CAPITAL,
        "frozen_cash": 0.0,
        "last_settle_date": str(date.today()),
        "positions": [],
        "transactions": []
    }

def _save_json_data(data: Dict[str, Any]):
    os.makedirs(os.path.dirname(PAPER_DATA_FILE), exist_ok=True)
    with open(PAPER_DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def init_paper_tables():
    conn = get_db_connection()
    if not conn:
        return
    try:
        with conn.cursor() as cursor:
            # 1. 模拟账户表
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS paper_account (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    account_id VARCHAR(32) NOT NULL UNIQUE,
                    initial_capital DECIMAL(16, 2) NOT NULL DEFAULT 1000000.00,
                    available_cash DECIMAL(16, 2) NOT NULL DEFAULT 1000000.00,
                    frozen_cash DECIMAL(16, 2) NOT NULL DEFAULT 0.00,
                    last_settle_date DATE NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """)
            # 2. 模拟持仓表（含 T+1 可用股数与今日买入冻结股数）
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS paper_positions (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    account_id VARCHAR(32) NOT NULL,
                    symbol VARCHAR(20) NOT NULL,
                    name VARCHAR(50) NOT NULL,
                    shares INT NOT NULL,
                    available_shares INT NOT NULL,
                    today_buy_shares INT NOT NULL DEFAULT 0,
                    cost_price DECIMAL(10, 3) NOT NULL,
                    last_buy_date DATE NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY uk_acc_sym (account_id, symbol)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """)
            # 3. 模拟成交流水表
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS paper_transactions (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    account_id VARCHAR(32) NOT NULL,
                    symbol VARCHAR(20) NOT NULL,
                    name VARCHAR(50) NOT NULL,
                    side VARCHAR(10) NOT NULL,
                    price DECIMAL(10, 3) NOT NULL,
                    shares INT NOT NULL,
                    amount DECIMAL(16, 2) NOT NULL,
                    commission DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
                    stamp_duty DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
                    realized_pnl DECIMAL(16, 2) NOT NULL DEFAULT 0.00,
                    settlement_type VARCHAR(10) NOT NULL DEFAULT 'T+1',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """)
            try:
                cursor.execute("ALTER TABLE paper_positions ADD COLUMN today_buy_shares INT NOT NULL DEFAULT 0")
            except Exception:
                pass
            try:
                cursor.execute("ALTER TABLE paper_positions ADD COLUMN last_buy_date DATE NULL")
            except Exception:
                pass
            try:
                cursor.execute("ALTER TABLE paper_transactions ADD COLUMN settlement_type VARCHAR(10) NOT NULL DEFAULT 'T+1'")
            except Exception:
                pass

            cursor.execute("SELECT account_id FROM paper_account WHERE account_id = 'default'")
            if not cursor.fetchone():
                cursor.execute("""
                    INSERT INTO paper_account (account_id, initial_capital, available_cash, frozen_cash, last_settle_date)
                    VALUES ('default', %s, %s, 0.00, %s)
                """, (DEFAULT_INITIAL_CAPITAL, DEFAULT_INITIAL_CAPITAL, date.today()))
        conn.commit()
    except Exception as e:
        print(f"[Paper DB Init Error]: {e}")
    finally:
        conn.close()

init_paper_tables()

# --------------------------------------------------------------------------
# 自动 T+1 跨日持仓解冻结算引擎 (Daily Roll-over & Settlement)
# --------------------------------------------------------------------------

def check_and_settle_daily_t1(account_id: str = "default", force: bool = False) -> bool:
    """
    检查并自动执行跨日 T+1 持仓解冻：
    若当前自然日期与上次结算日不同或 force=True，将所有持仓的今日买入部分解冻：
    available_shares = shares, today_buy_shares = 0
    """
    today_str = str(date.today())
    settled = False

    # 1. 尝试 MySQL 结算
    conn = get_db_connection()
    if conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute("SELECT last_settle_date FROM paper_account WHERE account_id = %s", (account_id,))
                row = cursor.fetchone()
                last_date_str = str(row["last_settle_date"]) if (row and row["last_settle_date"]) else ""
                
                if force or last_date_str != today_str:
                    cursor.execute("""
                        UPDATE paper_positions
                        SET available_shares = shares, today_buy_shares = 0
                        WHERE account_id = %s
                    """, (account_id,))
                    cursor.execute("""
                        UPDATE paper_account
                        SET last_settle_date = %s
                        WHERE account_id = %s
                    """, (today_str, account_id))
                    conn.commit()
                    settled = True
        except Exception as e:
            print(f"[Daily Settle DB Error]: {e}")
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # 2. JSON 降级同步
    json_data = _load_json_data()
    if force or json_data.get("last_settle_date") != today_str:
        for p in json_data.get("positions", []):
            p["available_shares"] = p.get("shares", 0)
            p["today_buy_shares"] = 0
        json_data["last_settle_date"] = today_str
        _save_json_data(json_data)
        settled = True

    return settled

# --------------------------------------------------------------------------
# 账户资金与持仓基础操作
# --------------------------------------------------------------------------

def get_paper_account(account_id: str = "default") -> Dict[str, Any]:
    """获取模拟盘资金账户信息"""
    check_and_settle_daily_t1(account_id)
    conn = get_db_connection()
    if conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute("SELECT account_id, initial_capital, available_cash, frozen_cash, last_settle_date FROM paper_account WHERE account_id = %s", (account_id,))
                row = cursor.fetchone()
                if row:
                    return {
                        "account_id": row["account_id"],
                        "initial_capital": float(row["initial_capital"]),
                        "available_cash": float(row["available_cash"]),
                        "frozen_cash": float(row["frozen_cash"]),
                        "last_settle_date": str(row.get("last_settle_date") or date.today())
                    }
        except Exception:
            pass
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # JSON 降级
    json_data = _load_json_data()
    return {
        "account_id": account_id,
        "initial_capital": float(json_data.get("initial_capital", DEFAULT_INITIAL_CAPITAL)),
        "available_cash": float(json_data.get("available_cash", json_data.get("cash", DEFAULT_INITIAL_CAPITAL))),
        "frozen_cash": float(json_data.get("frozen_cash", 0.0)),
        "last_settle_date": str(json_data.get("last_settle_date", date.today()))
    }

def init_or_reset_paper_account(initial_capital: float, reset_positions: bool = True, account_id: str = "default") -> Dict[str, Any]:
    """设置初始本金或重置模拟账户"""
    if initial_capital <= 0:
        raise ValueError("初始本金必须大于 0")

    today_str = str(date.today())
    conn = get_db_connection()
    if conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute("""
                    INSERT INTO paper_account (account_id, initial_capital, available_cash, frozen_cash, last_settle_date)
                    VALUES (%s, %s, %s, 0.00, %s)
                    ON DUPLICATE KEY UPDATE 
                        initial_capital = VALUES(initial_capital),
                        available_cash = VALUES(available_cash),
                        frozen_cash = 0.00,
                        last_settle_date = VALUES(last_settle_date)
                """, (account_id, initial_capital, initial_capital, today_str))

                if reset_positions:
                    cursor.execute("DELETE FROM paper_positions WHERE account_id = %s", (account_id,))
                    cursor.execute("DELETE FROM paper_transactions WHERE account_id = %s", (account_id,))
            conn.commit()
        except Exception as e:
            print(f"[Paper DB Init Error]: {e}")
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # JSON 降级
    json_data = _load_json_data()
    json_data["initial_capital"] = initial_capital
    json_data["available_cash"] = initial_capital
    json_data["frozen_cash"] = 0.0
    json_data["last_settle_date"] = today_str
    if reset_positions:
        json_data["positions"] = []
        json_data["transactions"] = []
    _save_json_data(json_data)

    return get_paper_account_overview(account_id)

def get_paper_positions(account_id: str = "default") -> List[Dict[str, Any]]:
    """获取模拟盘持仓列表（含 T+1 可用股数与今日买入冻结数）"""
    check_and_settle_daily_t1(account_id)
    positions = []
    conn = get_db_connection()
    if conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute("""
                    SELECT symbol, name, shares, available_shares, today_buy_shares, cost_price, updated_at
                    FROM paper_positions
                    WHERE account_id = %s AND shares > 0
                    ORDER BY id DESC
                """, (account_id,))
                rows = cursor.fetchall()
                for r in rows:
                    rules = get_instrument_trading_rules(r["symbol"])
                    positions.append({
                        "symbol": r["symbol"],
                        "name": r["name"],
                        "shares": int(r["shares"]),
                        "available_shares": int(r.get("available_shares") if r.get("available_shares") is not None else (r["shares"] if rules["is_t0"] else 0)),
                        "today_buy_shares": int(r.get("today_buy_shares") or 0),
                        "cost_price": float(r["cost_price"]),
                        "settlement": rules["settlement"],
                        "is_t0": rules["is_t0"],
                        "updated_at": str(r["updated_at"])
                    })
                return positions
        except Exception:
            pass
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # JSON 降级
    json_data = _load_json_data()
    res = []
    for p in json_data.get("positions", []):
        rules = get_instrument_trading_rules(p["symbol"])
        res.append({
            "symbol": p["symbol"],
            "name": p["name"],
            "shares": int(p["shares"]),
            "available_shares": int(p.get("available_shares", p["shares"] if rules["is_t0"] else 0)),
            "today_buy_shares": int(p.get("today_buy_shares", 0)),
            "cost_price": float(p["cost_price"]),
            "settlement": rules["settlement"],
            "is_t0": rules["is_t0"],
            "updated_at": p.get("updated_at", "")
        })
    return res

def get_paper_transactions(account_id: str = "default", limit: int = 50, symbol: Optional[str] = None) -> List[Dict[str, Any]]:
    """获取模拟盘历史成交流水"""
    txs = []
    conn = get_db_connection()
    if conn:
        try:
            with conn.cursor() as cursor:
                if symbol:
                    pure_sym = "".join(filter(str.isdigit, symbol))
                    cursor.execute("""
                        SELECT symbol, name, side, price, shares, amount, commission, stamp_duty, realized_pnl, settlement_type, created_at
                        FROM paper_transactions
                        WHERE account_id = %s AND symbol LIKE %s
                        ORDER BY id DESC
                        LIMIT %s
                    """, (account_id, f"%{pure_sym}%", limit))
                else:
                    cursor.execute("""
                        SELECT symbol, name, side, price, shares, amount, commission, stamp_duty, realized_pnl, settlement_type, created_at
                        FROM paper_transactions
                        WHERE account_id = %s
                        ORDER BY id DESC
                        LIMIT %s
                    """, (account_id, limit))
                rows = cursor.fetchall()
                for r in rows:
                    txs.append({
                        "symbol": r["symbol"],
                        "name": r["name"],
                        "side": r["side"],
                        "price": float(r["price"]),
                        "shares": int(r["shares"]),
                        "amount": float(r["amount"]),
                        "commission": float(r["commission"]),
                        "stamp_duty": float(r["stamp_duty"]),
                        "realized_pnl": float(r["realized_pnl"]),
                        "settlement_type": r.get("settlement_type", "T+1"),
                        "created_at": str(r["created_at"])
                    })
                return txs
        except Exception:
            pass
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # JSON 降级
    json_data = _load_json_data()
    raw_txs = json_data.get("transactions", [])
    if symbol:
        pure_sym = "".join(filter(str.isdigit, symbol))
        raw_txs = [t for t in raw_txs if pure_sym in t.get("symbol", "")]
    return raw_txs[:limit]

# --------------------------------------------------------------------------
# 委托校验与交易上限计算 (Trade Limits & Validation)
# --------------------------------------------------------------------------

def calculate_trade_limits(symbol: str, price: float, side: str = "BUY", fraction: float = 1.0, account_id: str = "default") -> Dict[str, Any]:
    """
    计算当前委托价格下的交易上限、手续费预估与 T+0/T+1 规则说明
    """
    rules = get_instrument_trading_rules(symbol)
    account = get_paper_account(account_id)
    positions = get_paper_positions(account_id)
    cur_pos = next((p for p in positions if p["symbol"] == symbol), None)
    
    quote = fetch_tencent_stock_quote(symbol)
    prev_close = float(quote.get("prev_close", price)) if quote else price

    # 涨跌停价格区间
    limit_pct = rules.get("price_limit_pct")
    upper_limit = round(prev_close * (1 + limit_pct), 2) if limit_pct else None
    lower_limit = round(prev_close * (1 - limit_pct), 2) if limit_pct else None

    price_error = None
    if limit_pct and price > upper_limit:
        price_error = f"委托价 ¥{price:.2f} 超过当日涨停价 ¥{upper_limit:.2f}"
    elif limit_pct and price < lower_limit:
        price_error = f"委托价 ¥{price:.2f} 低于当日跌停价 ¥{lower_limit:.2f}"

    min_step = rules["min_shares"]
    avail_cash = account["available_cash"]
    
    if side.upper() == "BUY":
        max_possible_shares = 0
        if price > 0:
            target_spend = avail_cash * max(0.0, min(1.0, fraction))
            max_raw = target_spend / price
            max_possible_shares = int(max_raw // min_step) * min_step
            while max_possible_shares > 0:
                est_amt = max_possible_shares * price
                fees = calculate_trade_fees(est_amt, "BUY", symbol)
                if (est_amt + fees["total_fee"]) <= avail_cash:
                    break
                max_possible_shares -= min_step

        target_shares = max_possible_shares
        trade_amount = round(target_shares * price, 2)
        fees = calculate_trade_fees(trade_amount, "BUY", symbol)
        total_required = round(trade_amount + fees["total_fee"], 2)

        return {
            "symbol": symbol,
            "side": "BUY",
            "price": price,
            "rules": rules,
            "upper_limit": upper_limit,
            "lower_limit": lower_limit,
            "price_error": price_error,
            "available_cash": avail_cash,
            "max_shares": max_possible_shares,
            "max_lots": int(max_possible_shares // min_step) if min_step > 0 else 0,
            "target_shares": target_shares,
            "trade_amount": trade_amount,
            "commission": fees["commission"],
            "stamp_duty": 0.0,
            "total_fee": fees["total_fee"],
            "total_required": total_required,
            "total_cost": total_required,
            "is_valid": target_shares >= min_step and total_required <= avail_cash and not price_error
        }
    else:
        # SELL: 可用股数严格受 T+1/T+0 控制
        total_shares = cur_pos["shares"] if cur_pos else 0
        available_shares = cur_pos["available_shares"] if cur_pos else 0
        today_buy_shares = cur_pos.get("today_buy_shares", 0) if cur_pos else 0

        target_shares = int(available_shares * max(0.0, min(1.0, fraction)) // min_step) * min_step
        if fraction >= 1.0 or target_shares > available_shares:
            target_shares = available_shares

        trade_amount = round(target_shares * price, 2)
        fees = calculate_trade_fees(trade_amount, "SELL", symbol)
        net_receive = round(trade_amount - fees["total_fee"], 2)

        return {
            "symbol": symbol,
            "side": "SELL",
            "price": price,
            "rules": rules,
            "upper_limit": upper_limit,
            "lower_limit": lower_limit,
            "price_error": price_error,
            "total_shares": total_shares,
            "available_shares": available_shares,
            "max_shares": available_shares,
            "max_lots": int(available_shares // min_step) if min_step > 0 else 0,
            "today_buy_shares": today_buy_shares,
            "target_shares": target_shares,
            "trade_amount": trade_amount,
            "commission": fees["commission"],
            "stamp_duty": fees["stamp_duty"],
            "total_fee": fees["total_fee"],
            "net_receive": net_receive,
            "is_valid": target_shares > 0 and target_shares <= available_shares and not price_error
        }

# --------------------------------------------------------------------------
# 买入与卖出执行引擎 (支持 T+0 / T+1 / 涨跌停严格校验)
# --------------------------------------------------------------------------

def execute_paper_buy(symbol: str, name: str, price: float, shares: int, account_id: str = "default") -> Dict[str, Any]:
    """
    执行模拟买入：
    - 校验 A 股整手限制 (100的整数倍)
    - 校验价格合法性与涨跌停限制
    - T+0 标的：available_shares 立即增加
    - T+1 标的 (普通A股)：shares 增加，但 available_shares 当日不增加（锁定为今日买入，次日解冻）
    """
    if price <= 0:
        raise ValueError("买入价格必须大于 0")
    
    rules = get_instrument_trading_rules(symbol)
    min_step = rules["min_shares"]

    if shares <= 0 or (shares % min_step != 0 and rules["type"] != "OVERSEAS"):
        raise ValueError(f"【{rules['type_name']}】委托买入数量必须为 {min_step} {rules['shares_unit_name']}（1手）的整数倍！")

    # 涨跌停校验
    quote = fetch_tencent_stock_quote(symbol)
    if quote and rules.get("price_limit_pct"):
        prev_close = float(quote.get("prev_close", price))
        upper_limit = round(prev_close * (1 + rules["price_limit_pct"]), 2)
        if price > upper_limit:
            raise ValueError(f"【A股涨跌停规则拦截】委托买入价格 ¥{price:.2f} 超过当日涨停价 ¥{upper_limit:.2f}，无法下单！")

    amount = round(price * shares, 2)
    fees = calculate_trade_fees(amount, "BUY", symbol)
    total_cost = round(amount + fees["total_fee"], 2)

    account = get_paper_account(account_id)
    if account["available_cash"] < total_cost:
        raise ValueError(f"可用资金不足！需要 ¥{total_cost:.2f}（含佣金 ¥{fees['commission']:.2f}），当前可用资金仅为 ¥{account['available_cash']:.2f}")

    today_str = str(date.today())
    is_t0 = rules["is_t0"]
    settlement_type = rules["settlement"]

    # 1. 写入 MySQL
    conn = get_db_connection()
    if conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute("""
                    UPDATE paper_account
                    SET available_cash = available_cash - %s
                    WHERE account_id = %s AND available_cash >= %s
                """, (total_cost, account_id, total_cost))

                cursor.execute("""
                    SELECT shares, available_shares, today_buy_shares, cost_price 
                    FROM paper_positions 
                    WHERE account_id = %s AND symbol = %s
                """, (account_id, symbol))
                existing = cursor.fetchone()
                
                if existing:
                    old_shares = int(existing["shares"])
                    old_avail = int(existing.get("available_shares", 0))
                    old_today = int(existing.get("today_buy_shares", 0))
                    old_cost = float(existing["cost_price"])
                    
                    new_shares = old_shares + shares
                    new_avail = (old_avail + shares) if is_t0 else old_avail
                    new_today = (old_today + shares) if not is_t0 else 0
                    new_cost = round((old_cost * old_shares + total_cost) / new_shares, 3)

                    cursor.execute("""
                        UPDATE paper_positions
                        SET shares = %s, available_shares = %s, today_buy_shares = %s, cost_price = %s, name = %s, last_buy_date = %s
                        WHERE account_id = %s AND symbol = %s
                    """, (new_shares, new_avail, new_today, new_cost, name, today_str, account_id, symbol))
                else:
                    cost_price = round(total_cost / shares, 3)
                    init_avail = shares if is_t0 else 0
                    init_today = 0 if is_t0 else shares
                    cursor.execute("""
                        INSERT INTO paper_positions (account_id, symbol, name, shares, available_shares, today_buy_shares, cost_price, last_buy_date)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """, (account_id, symbol, name, shares, init_avail, init_today, cost_price, today_str))

                cursor.execute("""
                    INSERT INTO paper_transactions (account_id, symbol, name, side, price, shares, amount, commission, stamp_duty, realized_pnl, settlement_type)
                    VALUES (%s, %s, %s, 'BUY', %s, %s, %s, %s, 0.00, 0.00, %s)
                """, (account_id, symbol, name, price, shares, amount, fees["commission"], settlement_type))
            conn.commit()
        except Exception as e:
            print(f"[Paper DB Buy Error]: {e}")
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # 2. 同步 JSON 状态
    json_data = _load_json_data()
    json_data["available_cash"] = round(json_data.get("available_cash", account["available_cash"]) - total_cost, 2)

    positions = json_data.get("positions", [])
    found = False
    for p in positions:
        if p["symbol"] == symbol:
            old_s = p.get("shares", 0)
            old_avail = p.get("available_shares", 0)
            old_today = p.get("today_buy_shares", 0)
            old_c = p.get("cost_price", price)
            new_s = old_s + shares
            
            p["shares"] = new_s
            p["available_shares"] = (old_avail + shares) if is_t0 else old_avail
            p["today_buy_shares"] = (old_today + shares) if not is_t0 else 0
            p["cost_price"] = round((old_c * old_s + total_cost) / new_s, 3)
            p["name"] = name
            p["last_buy_date"] = today_str
            found = True
            break
    if not found:
        positions.insert(0, {
            "symbol": symbol,
            "name": name,
            "shares": shares,
            "available_shares": shares if is_t0 else 0,
            "today_buy_shares": 0 if is_t0 else shares,
            "cost_price": round(total_cost / shares, 3),
            "last_buy_date": today_str,
            "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        })
    json_data["positions"] = positions

    txs = json_data.get("transactions", [])
    txs.insert(0, {
        "symbol": symbol,
        "name": name,
        "side": "BUY",
        "price": price,
        "shares": shares,
        "amount": amount,
        "commission": fees["commission"],
        "stamp_duty": 0.0,
        "realized_pnl": 0.0,
        "settlement_type": settlement_type,
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    })
    json_data["transactions"] = txs
    _save_json_data(json_data)

    settle_tip = "【T+0随时可卖】" if is_t0 else "【T+1锁定中·次日可卖】"
    return {
        "status": "success",
        "message": f"成功买入 {name} ({symbol}) {shares} 股 (¥{price:.2f}/股)，支付金额 ¥{total_cost:.2f} (含佣金 ¥{fees['commission']:.2f}) {settle_tip}",
        "settlement_type": settlement_type,
        "is_t0": is_t0
    }

def execute_paper_sell(symbol: str, price: float, shares: int, account_id: str = "default") -> Dict[str, Any]:
    """
    执行模拟卖出：
    - 严格遵循 A 股 T+1 交易规则（校验 available_shares，禁止卖出当日新买入的锁定股票）
    - 校验跌停价限制
    - 扣减可用与总持仓，清仓已实现盈亏并结转资金
    """
    if price <= 0:
        raise ValueError("卖出价格必须大于 0")
    if shares <= 0:
        raise ValueError("卖出股数必须大于 0")

    rules = get_instrument_trading_rules(symbol)

    # 跌停校验
    quote = fetch_tencent_stock_quote(symbol)
    if quote and rules.get("price_limit_pct"):
        prev_close = float(quote.get("prev_close", price))
        lower_limit = round(prev_close * (1 - rules["price_limit_pct"]), 2)
        if price < lower_limit:
            raise ValueError(f"【A股跌停限制拦截】委托卖出价格 ¥{price:.2f} 低于当日跌停价 ¥{lower_limit:.2f}，无法下单！")

    positions = get_paper_positions(account_id)
    cur_pos = next((p for p in positions if p["symbol"] == symbol), None)
    if not cur_pos:
        raise ValueError(f"未持有证券 {symbol}，无法执行卖出平仓")

    stock_name = cur_pos["name"]
    cur_shares = int(cur_pos["shares"])
    cur_available = int(cur_pos.get("available_shares", 0))
    today_buy = int(cur_pos.get("today_buy_shares", 0))
    cost_price = float(cur_pos["cost_price"])

    # 核心 T+1 规则拦截
    if shares > cur_available:
        if shares <= cur_shares and not rules["is_t0"]:
            raise ValueError(
                f"【A股 T+1 交易制度拦截】今日买入的 {today_buy} 股需在下一个交易日(T+1)解冻后方可卖出！"
                f"当前总持仓 {cur_shares} 股，但今日可用卖出股数仅为 {cur_available} 股。"
            )
        else:
            raise ValueError(f"可用卖出数量不足！当前持仓总数 {cur_shares} 股 (今日可用 {cur_available} 股)，尝试卖出 {shares} 股。")

    amount = round(price * shares, 2)
    fees = calculate_trade_fees(amount, "SELL", symbol)
    net_cash_in = round(amount - fees["total_fee"], 2)
    realized_pnl = round((price - cost_price) * shares - fees["total_fee"], 2)

    # 1. 写入 MySQL
    conn = get_db_connection()
    if conn:
        try:
            with conn.cursor() as cursor:
                if shares >= cur_shares:
                    cursor.execute("DELETE FROM paper_positions WHERE account_id = %s AND symbol = %s", (account_id, symbol))
                else:
                    cursor.execute("""
                        UPDATE paper_positions
                        SET shares = shares - %s, available_shares = available_shares - %s
                        WHERE account_id = %s AND symbol = %s
                    """, (shares, shares, account_id, symbol))

                cursor.execute("""
                    UPDATE paper_account
                    SET available_cash = available_cash + %s
                    WHERE account_id = %s
                """, (net_cash_in, account_id))

                cursor.execute("""
                    INSERT INTO paper_transactions (account_id, symbol, name, side, price, shares, amount, commission, stamp_duty, realized_pnl, settlement_type)
                    VALUES (%s, %s, %s, 'SELL', %s, %s, %s, %s, %s, %s, %s)
                """, (account_id, symbol, stock_name, price, shares, amount, fees["commission"], fees["stamp_duty"], realized_pnl, rules["settlement"]))
            conn.commit()
        except Exception as e:
            print(f"[Paper DB Sell Error]: {e}")
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # 2. JSON 降级同步
    json_data = _load_json_data()
    json_data["available_cash"] = round(json_data.get("available_cash", 0.0) + net_cash_in, 2)
    new_pos_list = []
    for p in json_data.get("positions", []):
        if p["symbol"] == symbol:
            rem_shares = p["shares"] - shares
            if rem_shares > 0:
                p["shares"] = rem_shares
                p["available_shares"] = max(0, p.get("available_shares", 0) - shares)
                new_pos_list.append(p)
        else:
            new_pos_list.append(p)
    json_data["positions"] = new_pos_list

    txs = json_data.get("transactions", [])
    txs.insert(0, {
        "symbol": symbol,
        "name": stock_name,
        "side": "SELL",
        "price": price,
        "shares": shares,
        "amount": amount,
        "commission": fees["commission"],
        "stamp_duty": fees["stamp_duty"],
        "realized_pnl": realized_pnl,
        "settlement_type": rules["settlement"],
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    })
    json_data["transactions"] = txs
    _save_json_data(json_data)

    return {
        "status": "success",
        "message": f"成功卖出 {stock_name} ({symbol}) {shares} 股，回笼资金 ¥{net_cash_in:.2f} (扣减印花税 ¥{fees['stamp_duty']:.2f}, 佣金 ¥{fees['commission']:.2f})",
        "realized_pnl": f"{realized_pnl:+.2f}"
    }

# --------------------------------------------------------------------------
# 全景模拟账户概览计算器 (Market Value & PnL Overview)
# --------------------------------------------------------------------------

def get_paper_account_overview(account_id: str = "default") -> Dict[str, Any]:
    """
    计算全景账户资产净值、持仓市值、累计收益与每只持仓的实时行情和 T+1 状态
    """
    account = get_paper_account(account_id)
    positions = get_paper_positions(account_id)
    
    total_market_val = 0.0
    total_floating_pnl = 0.0
    total_cost_val = 0.0

    enhanced_positions = []
    
    for pos in positions:
        sym = pos["symbol"]
        shares = pos["shares"]
        avail_shares = pos.get("available_shares", 0)
        today_buy = pos.get("today_buy_shares", 0)
        cost_p = pos["cost_price"]
        rules = get_instrument_trading_rules(sym)

        quote = fetch_tencent_stock_quote(sym)
        latest_p = float(quote.get("latest_price", cost_p)) if quote else cost_p
        
        mkt_val = round(latest_p * shares, 2)
        total_market_val += mkt_val
        
        cost_total = round(cost_p * shares, 2)
        total_cost_val += cost_total
        
        pnl_amt = round(mkt_val - cost_total, 2)
        total_floating_pnl += pnl_amt
        pnl_pct = round((pnl_amt / cost_total) * 100, 2) if cost_total > 0 else 0.0

        enhanced_positions.append({
            "symbol": sym,
            "name": pos["name"],
            "shares": shares,
            "available_shares": avail_shares,
            "today_buy_shares": today_buy,
            "cost_price": cost_p,
            "current_price": latest_p,
            "market_value": mkt_val,
            "profit_amount": pnl_amt,
            "pnl_amount": pnl_amt,
            "profit_pct": pnl_pct,
            "pnl_pct": pnl_pct,
            "settlement": rules["settlement"],
            "is_t0": rules["is_t0"],
            "type_name": rules["type_name"]
        })

    init_cap = account["initial_capital"]
    avail_cash = account["available_cash"]
    total_assets = round(avail_cash + total_market_val, 2)
    
    total_pnl = round(total_assets - init_cap, 2)
    total_pnl_pct = round((total_pnl / init_cap) * 100, 2) if init_cap > 0 else 0.0

    return {
        "account_id": account_id,
        "initial_capital": init_cap,
        "available_cash": avail_cash,
        "cash": avail_cash,
        "market_value": round(total_market_val, 2),
        "total_market_value": round(total_market_val, 2),
        "total_asset": total_assets,
        "total_assets": total_assets,
        "total_profit": total_pnl,
        "total_return_amount": total_pnl,
        "total_pnl": total_pnl,
        "total_profit_pct": total_pnl_pct,
        "total_return_pct": total_pnl_pct,
        "total_pnl_pct": total_pnl_pct,
        "total_floating_pnl": round(total_floating_pnl, 2),
        "positions": enhanced_positions,
        "positions_count": len(enhanced_positions)
    }
