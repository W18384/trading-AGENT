import os
from dotenv import load_dotenv

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_API_BASE = os.getenv("OPENAI_API_BASE", "")
LLM_MODEL = os.getenv("LLM_MODEL", "qwen-max")
DASHSCOPE_API_KEY = os.getenv("DASHSCOPE_API_KEY", "")
TUSHARE_TOKEN = os.getenv("TUSHARE_TOKEN", "")
