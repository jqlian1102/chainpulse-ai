from src.config import Settings


def test_settings_parse_csv_symbols_and_timeframes() -> None:
    settings = Settings(
        analysis_symbols='BTCUSDT,ETHUSDT,SOLUSDT',
        analysis_timeframes='4h,1h,15m,5m',
    )

    assert settings.analysis_symbols == ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']
    assert settings.analysis_timeframes == ['4h', '1h', '15m', '5m']
