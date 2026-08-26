#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
src/utils/intent_parser.py
意图解析器：结合正则快速通道、Pydantic 校验与大模型推演，支持零 API Key 模式下 0ms 瞬间识别股票与调取专业行情
"""
import json
import re
from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.utils.llm_factory import get_llm
from src.tools.stock_card_data import get_stock_detail_card_data
from src.schemas.intent import UserIntentSchema, MarketTypeEnum

COMMON_STOCK_MAP = {
    "茅台": "600519", "贵州茅台": "600519",
    "宁德时代": "300750", "宁德": "300750",
    "好想你": "002582",
    "比亚迪": "002594",
    "东方财富": "300059", "东财": "300059",
    "中芯国际": "688981",
    "五粮液": "000858",
    "腾讯": "00700", "腾讯控股": "00700",
    "阿里巴巴": "BABA", "阿里": "BABA",
    "苹果": "AAPL", "特斯拉": "TSLA", "英伟达": "NVDA", "微软": "MSFT",
    "南银转债": "113050", "纳指ETF": "513100"
}

def parse_user_intent(user_prompt: str) -> Dict[str, Any]:
    """
    分析用户输入意图，识别是否属于股票查询/选股分析需求
    """
    user_prompt_clean = user_prompt.strip()

    # 1. 快速通道 A：纯 6 位 A 股股票代码或常见美港股代码检测（0ms 零延迟极速命中）
    code_match = re.search(r'\b(\d{6})\b', user_prompt_clean)
    if code_match:
        symbol = code_match.group(1)
        card_data = get_stock_detail_card_data(symbol_or_name=symbol, market_type="A股")
        return {
            "is_stock_query": True,
            "stock_name": card_data.get("name", symbol),
            "symbol": card_data.get("symbol", symbol),
            "market_type": card_data.get("market_type", "A股"),
            "stock_card": card_data
        }

    # 2. 快速通道 B：高频常见股票名称极速匹配
    for name, code in COMMON_STOCK_MAP.items():
        if name in user_prompt_clean:
            mkt = "美股" if code in ["AAPL", "TSLA", "NVDA", "MSFT", "BABA"] else ("港股" if code == "00700" else "A股")
            card_data = get_stock_detail_card_data(symbol_or_name=code, market_type=mkt)
            return {
                "is_stock_query": True,
                "stock_name": card_data.get("name", name),
                "symbol": card_data.get("symbol", code),
                "market_type": card_data.get("market_type", mkt),
                "stock_card": card_data
            }

    # 3. 智能通道 C：调用 LLM (或 MockQuantLLM 降级) 进行语义意图解析
    llm = get_llm(temperature=0.0)

    system_prompt = """你是一个专业的证券投研意图解析专家。
分析用户的输入，判断用户是否想要咨询、查询、分析某只股票，或进行选股决策。

如果用户提到特定股票（例如“贵州茅台”、“茅台”、“600519”、“宁德时代”、“英伟达”、“NVDA”、“帮我看看苹果股票”）：
请输出纯 JSON:
{
  "is_stock_query": true,
  "stock_name": "识别到的股票名称或简称",
  "symbol": "识别到的代码 (如 600519 或 NVDA，未识别填名称)",
  "market_type": "A股" 或 "美股" 或 "港股"
}

如果用户只是进行普通对话闲聊或问答（例如“你好”、“你是谁”、“什么是K线”）：
{
  "is_stock_query": false,
  "reply_text": "你对用户的友好回复"
}

重要：只返回纯 JSON，不要附加任何 Markdown 块语法。"""

    try:
        response = llm.invoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt_clean)
        ])
        
        content = response.content.strip()
        if content.startswith("```json"):
            content = content.replace("```json", "")
        if content.startswith("```"):
            content = content.replace("```", "")
        if content.endswith("```"):
            content = content[:-3]
        content_cleaned = content.strip()
        
        # Pydantic 强类型合规校验
        intent_model = UserIntentSchema.model_validate_json(content_cleaned)
        parsed = intent_model.model_dump()
        
        if parsed.get("is_stock_query"):
            # 获取完整专业卡片数据
            card_data = get_stock_detail_card_data(
                symbol_or_name=parsed.get("symbol") or parsed.get("stock_name", ""),
                market_type=parsed.get("market_type", "A股")
            )
            parsed["stock_card"] = card_data
            parsed["symbol"] = card_data["symbol"]
            parsed["stock_name"] = card_data["name"]
            parsed["market_type"] = card_data["market_type"]
            
        return parsed
    
    except Exception as e:
        print(f"[Intent Parser Fallback]: {e}")
        fallback = UserIntentSchema(
            is_stock_query=False,
            reply_text="您好！我是 AI 智能选股分析助手。您可以输入股票代码（如“600519”）或股票名称（如“贵州茅台”），我将为您调取专业行情数据并启动多智能体深度投研！"
        )
        return fallback.model_dump()
