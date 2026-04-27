from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    analysis_host: str = '0.0.0.0'
    analysis_port: int = 8100
    analysis_enable_ws: bool = True
    analysis_symbols: list[str] = ['BTCUSDT', 'ETHUSDT']
    analysis_timeframes: list[str] = ['5m', '15m', '1h', '4h']
    database_url: str = 'postgresql://agent:change_me@postgres:5432/btc_agent'
    redis_url: str = 'redis://redis:6379'
    binance_rest_base_url: str = 'https://fapi.binance.com'
    binance_ws_base_url: str = 'wss://fstream.binance.com'
    analysis_ws_idle_seconds: int = 60
    analysis_ws_pause_seconds: int = 300
    analysis_rest_poll_interval_seconds: int = 60
    analysis_backfill_check_seconds: int = 120
    analysis_gap_backfill_limit: int = 120

    model_config = SettingsConfigDict(env_file='.env', extra='ignore')

    @field_validator('analysis_symbols', 'analysis_timeframes', mode='before')
    @classmethod
    def parse_csv_list(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(',') if item.strip()]

        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
