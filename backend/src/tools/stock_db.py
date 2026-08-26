"""
trading-AGENT MySQL 本地化高速缓存与持久化引擎
支持：
1. 自动连接 Docker MySQL 8.0/9.x 并自动初始化建表 (CREATE TABLE IF NOT EXISTS)
2. 股票基础行情 (stock_info)、日/周/月K线 (stock_kline)、分时数据 (stock_minute) 的持久化
3. 增量同步机制：首次查询抓取全量入库，后续只增量追加最新交易日数据，其他时间直接毫秒级读库
4. 故障优雅降级：数据库不可用时自动无缝降级为实时接口，保证高可用
"""

import os
import pymysql
from pymysql.cursors import DictCursor
from typing import Dict, Any, List, Optional
from datetime import datetime, date

# 数据库配置 (可从环境变量或默认 Docker 容器配置加载)
DB_HOST = os.getenv("MYSQL_HOST", "localhost")
DB_PORT = int(os.getenv("MYSQL_PORT", 3306))
DB_USER = os.getenv("MYSQL_USER", "root")
DB_PASSWORD = os.getenv("MYSQL_PASSWORD", "123456")
DB_NAME = os.getenv("MYSQL_DATABASE", "trading_agent")

import time
_LAST_DB_CHECK = 0.0
_DB_AVAILABLE = True

def get_db_connection():
    """获取数据库连接（如果库不存在则自动创建，断网/未启动时快速降级）"""
    global _LAST_DB_CHECK, _DB_AVAILABLE
    now = time.time()
    if not _DB_AVAILABLE and (now - _LAST_DB_CHECK < 30.0):
        return None

    try:
        conn = pymysql.connect(
            host=DB_HOST,
            port=DB_PORT,
            user=DB_USER,
            password=DB_PASSWORD,
            database=DB_NAME,
            charset="utf8mb4",
            cursorclass=DictCursor,
            connect_timeout=0.5
        )
        _DB_AVAILABLE = True
        return conn
    except pymysql.err.OperationalError as e:
        if e.args and e.args[0] == 1049:
            try:
                root_conn = pymysql.connect(
                    host=DB_HOST,
                    port=DB_PORT,
                    user=DB_USER,
                    password=DB_PASSWORD,
                    charset="utf8mb4",
                    connect_timeout=0.5
                )
                with root_conn.cursor() as cur:
                    cur.execute(f"CREATE DATABASE IF NOT EXISTS {DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;")
                root_conn.close()
                _DB_AVAILABLE = True
                return pymysql.connect(
                    host=DB_HOST,
                    port=DB_PORT,
                    user=DB_USER,
                    password=DB_PASSWORD,
                    database=DB_NAME,
                    charset="utf8mb4",
                    cursorclass=DictCursor,
                    connect_timeout=0.5
                )
            except Exception:
                _DB_AVAILABLE = False
                _LAST_DB_CHECK = now
                return None
        _DB_AVAILABLE = False
        _LAST_DB_CHECK = now
        return None
    except Exception:
        _DB_AVAILABLE = False
        _LAST_DB_CHECK = now
        return None

def init_database_tables():
    """
    自动完成数据库表的初始化构建 (DDL)
    """
    conn = get_db_connection()
    if not conn:
        print("[MySQL Warning]: MySQL connection unavailable, running in in-memory mode.")
        return False

    try:
        with conn.cursor() as cur:
            # 1. 股票基础行情信息表
            cur.execute("""
            CREATE TABLE IF NOT EXISTS stock_info (
                symbol VARCHAR(20) PRIMARY KEY COMMENT '股票代码',
                name VARCHAR(100) NOT NULL COMMENT '股票名称',
                market VARCHAR(20) COMMENT '市场类型(A股/美股)',
                latest_price DECIMAL(12, 3) COMMENT '最新价',
                prev_close DECIMAL(12, 3) COMMENT '昨收价',
                change_pct DECIMAL(8, 2) COMMENT '涨跌幅%',
                pe DECIMAL(10, 2) COMMENT '市盈率PE',
                pb DECIMAL(10, 2) COMMENT '市净率PB',
                total_mv DECIMAL(18, 2) COMMENT '总市值',
                turnover_rate DECIMAL(8, 2) COMMENT '换手率%',
                raw_json TEXT COMMENT '原始完整扩展数据',
                updated_at DATETIME NOT NULL COMMENT '最后更新时间'
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='股票实时概况信息';
            """)

            # 2. 股票多周期 K 线历史数据表 (日K daily / 周K weekly / 月K monthly)
            cur.execute("""
            CREATE TABLE IF NOT EXISTS stock_kline (
                symbol VARCHAR(20) NOT NULL COMMENT '股票代码',
                period VARCHAR(20) NOT NULL COMMENT '周期: daily, weekly, monthly',
                trade_date VARCHAR(20) NOT NULL COMMENT '交易日期 YYYY-MM-DD',
                open DECIMAL(12, 3) NOT NULL,
                close DECIMAL(12, 3) NOT NULL,
                high DECIMAL(12, 3) NOT NULL,
                low DECIMAL(12, 3) NOT NULL,
                volume BIGINT NOT NULL COMMENT '成交量(手)',
                amount DECIMAL(18, 2) COMMENT '成交额',
                ma5 DECIMAL(12, 3) COMMENT 'MA5均线',
                ma10 DECIMAL(12, 3) COMMENT 'MA10均线',
                ma20 DECIMAL(12, 3) COMMENT 'MA20均线',
                ma30 DECIMAL(12, 3) COMMENT 'MA30均线',
                ma60 DECIMAL(12, 3) COMMENT 'MA60均线',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (symbol, period, trade_date),
                INDEX idx_sym_period (symbol, period, trade_date)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='股票历史K线数据表';
            """)

            # 3. 股票分时数据表 (当日 1 分钟走势)
            cur.execute("""
            CREATE TABLE IF NOT EXISTS stock_minute (
                symbol VARCHAR(20) NOT NULL COMMENT '股票代码',
                trade_date VARCHAR(20) NOT NULL COMMENT '交易日期 YYYY-MM-DD',
                minute_time VARCHAR(10) NOT NULL COMMENT '分时时间 HH:MM',
                price DECIMAL(12, 3) NOT NULL COMMENT '价格',
                avg_price DECIMAL(12, 3) NOT NULL COMMENT '均价',
                volume BIGINT NOT NULL COMMENT '该分时成交量',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (symbol, trade_date, minute_time)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='股票分时走势表';
            """)

        conn.commit()
        print("[MySQL Initialized]: trading_agent tables verified and initialized successfully.")
        return True
    except Exception as e:
        print(f"[MySQL Init Tables Error]: {e}")
        return False
    finally:
        conn.close()

# --------------------------------------------------------------------------
# K 线数据持久化与增量读取
# --------------------------------------------------------------------------
def save_kline_records_to_db(symbol: str, period: str, kline_rows: List[Dict[str, Any]]):
    """
    批量写入或增量更新 K 线记录 (ON DUPLICATE KEY UPDATE)
    """
    if not kline_rows:
        return
    conn = get_db_connection()
    if not conn:
        return

    try:
        sql = """
        INSERT INTO stock_kline 
        (symbol, period, trade_date, open, close, high, low, volume, amount, ma5, ma10, ma20, ma30, ma60)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE
            open=VALUES(open), close=VALUES(close), high=VALUES(high), low=VALUES(low),
            volume=VALUES(volume), amount=VALUES(amount),
            ma5=VALUES(ma5), ma10=VALUES(ma10), ma20=VALUES(ma20), ma30=VALUES(ma30), ma60=VALUES(ma60);
        """
        values = []
        for r in kline_rows:
            values.append((
                symbol,
                period,
                r.get("trade_date"),
                r.get("open"),
                r.get("close"),
                r.get("high"),
                r.get("low"),
                r.get("volume", 0),
                r.get("amount", 0.0),
                r.get("ma5"),
                r.get("ma10"),
                r.get("ma20"),
                r.get("ma30"),
                r.get("ma60")
            ))
        with conn.cursor() as cur:
            cur.executemany(sql, values)
        conn.commit()
    except Exception as e:
        print(f"[DB Save KLines Error]: {e}")
    finally:
        conn.close()

def load_kline_records_from_db(symbol: str, period: str) -> List[Dict[str, Any]]:
    """
    从数据库加载指定股票和周期的历史 K 线记录 (按交易日期升序)
    """
    conn = get_db_connection()
    if not conn:
        return []
    try:
        with conn.cursor() as cur:
            cur.execute("""
            SELECT trade_date, open, close, high, low, volume, amount, ma5, ma10, ma20, ma30, ma60
            FROM stock_kline
            WHERE symbol = %s AND period = %s
            ORDER BY trade_date ASC;
            """, (symbol, period))
            rows = cur.fetchall()
            return rows
    except Exception as e:
        print(f"[DB Load KLines Error]: {e}")
        return []
    finally:
        conn.close()

# --------------------------------------------------------------------------
# 分时数据持久化与缓存读取
# --------------------------------------------------------------------------
def save_minute_records_to_db(symbol: str, trade_date: str, minute_rows: List[Dict[str, Any]]):
    """
    批量写入分时数据
    """
    if not minute_rows:
        return
    conn = get_db_connection()
    if not conn:
        return
    try:
        sql = """
        INSERT INTO stock_minute (symbol, trade_date, minute_time, price, avg_price, volume)
        VALUES (%s, %s, %s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE price=VALUES(price), avg_price=VALUES(avg_price), volume=VALUES(volume);
        """
        values = []
        for r in minute_rows:
            values.append((
                symbol,
                trade_date,
                r.get("minute_time"),
                r.get("price"),
                r.get("avg_price"),
                r.get("volume", 0)
            ))
        with conn.cursor() as cur:
            cur.executemany(sql, values)
        conn.commit()
    except Exception as e:
        print(f"[DB Save Minute Error]: {e}")
    finally:
        conn.close()

def load_minute_records_from_db(symbol: str, trade_date: str) -> List[Dict[str, Any]]:
    """
    从数据库加载当日分时数据
    """
    conn = get_db_connection()
    if not conn:
        return []
    try:
        with conn.cursor() as cur:
            cur.execute("""
            SELECT minute_time, price, avg_price, volume
            FROM stock_minute
            WHERE symbol = %s AND trade_date = %s
            ORDER BY minute_time ASC;
            """, (symbol, trade_date))
            rows = cur.fetchall()
            return rows
    except Exception as e:
        print(f"[DB Load Minute Error]: {e}")
        return []
    finally:
        conn.close()

# --------------------------------------------------------------------------
# 股票基础行情持久化与缓存读取
# --------------------------------------------------------------------------
def clean_num(val, default=0.0):
    if val is None:
        return default
    if isinstance(val, (int, float)):
        return float(val)
    try:
        s = str(val).replace("%", "").replace("万", "").replace("亿", "").replace("手", "").replace("¥", "").replace(",", "").strip()
        return float(s) if s else default
    except Exception:
        return default

def save_stock_info_to_db(symbol: str, quote_data: Dict[str, Any]):
    """
    保存或更新股票基础行情
    """
    conn = get_db_connection()
    if not conn:
        return
    try:
        import json
        sql = """
        INSERT INTO stock_info (symbol, name, market, latest_price, prev_close, change_pct, pe, pb, total_mv, turnover_rate, raw_json, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW())
        ON DUPLICATE KEY UPDATE
            name=VALUES(name), market=VALUES(market), latest_price=VALUES(latest_price),
            prev_close=VALUES(prev_close), change_pct=VALUES(change_pct),
            pe=VALUES(pe), pb=VALUES(pb), total_mv=VALUES(total_mv),
            turnover_rate=VALUES(turnover_rate), raw_json=VALUES(raw_json),
            updated_at=NOW();
        """
        with conn.cursor() as cur:
            cur.execute(sql, (
                symbol,
                quote_data.get("name", ""),
                quote_data.get("market_type") or quote_data.get("market", "A股"),
                clean_num(quote_data.get("latest_price")),
                clean_num(quote_data.get("prev_close")),
                clean_num(quote_data.get("change_pct")),
                clean_num(quote_data.get("pe_ttm") or quote_data.get("pe")),
                clean_num(quote_data.get("pb")),
                clean_num(quote_data.get("total_mv") or quote_data.get("total_market_val")),
                clean_num(quote_data.get("turnover_rate")),
                json.dumps(quote_data, ensure_ascii=False)
            ))
        conn.commit()
    except Exception as e:
        print(f"[DB Save Info Error]: {e}")
    finally:
        conn.close()

# 初始化检查
init_database_tables()
