"""
src/schemas/intent.py
用户意图识别与股票查询解析的 Pydantic 强类型合规契约
"""

from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field, field_validator

class MarketTypeEnum(str, Enum):
    A_SHARE = "A股"
    US_SHARE = "美股"
    HK_SHARE = "港股"

class UserIntentSchema(BaseModel):
    """
    用户自然语言意图识别合规模型
    """
    is_stock_query: bool = Field(
        description="是否属于针对特定股票的查询/分析/回测意图"
    )
    stock_name: Optional[str] = Field(
        default=None,
        description="识别到的股票名称或简称，如 '贵州茅台', '好想你', '英伟达'"
    )
    symbol: Optional[str] = Field(
        default=None,
        description="识别到的股票代码，如 '600519', '002582', 'NVDA'"
    )
    market_type: MarketTypeEnum = Field(
        default=MarketTypeEnum.A_SHARE,
        description="所属证券市场类型"
    )
    reply_text: Optional[str] = Field(
        default=None,
        description="非股票查询时的友好问答回复"
    )

    @field_validator("market_type", mode="before")
    @classmethod
    def normalize_market_type(cls, v):
        if isinstance(v, str):
            v_str = v.strip()
            if "美" in v_str or "US" in v_str.upper() or "NASDAQ" in v_str.upper() or "NYSE" in v_str.upper():
                return MarketTypeEnum.US_SHARE
            if "港" in v_str or "HK" in v_str.upper():
                return MarketTypeEnum.HK_SHARE
            return MarketTypeEnum.A_SHARE
        return v
