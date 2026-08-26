"""
src/schemas/sentinel.py
AI 实时盯盘与自动买卖点决策的 Pydantic 强类型合规契约
"""

from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field, field_validator

class ActionEnum(str, Enum):
    BUY = "BUY"
    SELL = "SELL"
    HOLD = "HOLD"

class SentinelDecisionSchema(BaseModel):
    """
    AI 盯盘买卖决策强类型校验模型
    """
    action: ActionEnum = Field(
        description="操作决策：BUY(买入) / SELL(卖出/止盈止损) / HOLD(观望)"
    )
    confidence: int = Field(
        default=80,
        ge=0,
        le=100,
        description="决策置信度评分 (0-100)"
    )
    shares_fraction: float = Field(
        default=0.5,
        ge=0.05,
        le=1.0,
        description="建议动用仓位比例 (0.05 - 1.0)"
    )
    reason: str = Field(
        ...,
        min_length=2,
        description="核心决策理由与量化依据"
    )
    target_price: Optional[float] = Field(
        default=None,
        description="预期目标止盈价"
    )
    stop_loss_price: Optional[float] = Field(
        default=None,
        description="硬性风控止损价"
    )

    @field_validator("action", mode="before")
    @classmethod
    def normalize_action(cls, v):
        if isinstance(v, str):
            v_upper = v.strip().upper()
            if "BUY" in v_upper or "买" in v_upper:
                return ActionEnum.BUY
            if "SELL" in v_upper or "卖" in v_upper:
                return ActionEnum.SELL
            if "HOLD" in v_upper or "观望" in v_upper or "持" in v_upper:
                return ActionEnum.HOLD
        return v
