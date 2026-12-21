import glob
import json
import logging
import os

import decky
import yaml
from logging_handler import SystemdHandler

LOG_DIR = getattr(decky, "DECKY_PLUGIN_LOG_DIR", "/tmp")
LOG_LOCATION = os.path.join(LOG_DIR, "WM3FanControl_py.log")
LOG_LEVEL = logging.INFO


def setup_logger():
    file_format = "[%(asctime)s | %(filename)s:%(lineno)s:%(funcName)s] %(levelname)s: %(message)s"
    systemd_format = "[%(filename)s:%(lineno)s:%(funcName)s] %(levelname)s: %(message)s"

    systemd_handler = SystemdHandler()
    systemd_handler.setFormatter(logging.Formatter(systemd_format))

    try:
        log = decky.logger
    except Exception:
        log = logging.getLogger(__name__)

    log.setLevel(LOG_LEVEL)
    log.addHandler(systemd_handler)

    try:
        os.makedirs(LOG_DIR, exist_ok=True)
        file_handler = logging.FileHandler(filename=LOG_LOCATION, mode="w")
        file_handler.setFormatter(logging.Formatter(file_format))
        log.addHandler(file_handler)
    except OSError:
        pass

    return log


logger = setup_logger()

DECKY_PLUGIN_DIR = decky.DECKY_PLUGIN_DIR
DECKY_PLUGIN_PY_DIR = f"{DECKY_PLUGIN_DIR}/py_modules"

FAN_CONFIG_DIR = f"{DECKY_PLUGIN_PY_DIR}/fan_config"
FAN_HWMON_CONFIG_DIR = f"{FAN_CONFIG_DIR}/hwmon"
FAN_EC_CONFIG_DIR = f"{FAN_CONFIG_DIR}/ec"

HWMON_CONFS = glob.glob(f"{FAN_HWMON_CONFIG_DIR}/*.yml")
EC_CONFS = glob.glob(f"{FAN_EC_CONFIG_DIR}/*.yml")

HWMON_SCHEMA = f"{FAN_CONFIG_DIR}/schema/hwmon.json"
EC_SCHEMA = f"{FAN_CONFIG_DIR}/schema/ec.json"

CONFIG_KEY = "WM3FanControl"

CPU_ID = ""
CPU_VENDOR = ""
VENDOR_NAME = ""
PRODUCT_NAME = ""
BOARD_NAME = ""
BOARD_VENDOR = ""
PRODUCT_VERSION = ""


def _read_text(path: str) -> str:
    try:
        with open(path, "r") as f:
            return f.read().strip()
    except Exception:
        return ""


try:
    cpuinfo = _read_text("/proc/cpuinfo")
    if "model name" in cpuinfo:
        CPU_ID = cpuinfo.split("model name")[1].split(":")[1].split("\n")[0].strip()
    if "vendor_id" in cpuinfo:
        CPU_VENDOR = cpuinfo.split("vendor_id")[1].split(":")[1].split("\n")[0].strip()
    VENDOR_NAME = _read_text("/sys/devices/virtual/dmi/id/sys_vendor")
    PRODUCT_NAME = _read_text("/sys/devices/virtual/dmi/id/product_name")
    BOARD_NAME = _read_text("/sys/devices/virtual/dmi/id/board_name")
    BOARD_VENDOR = _read_text("/sys/devices/virtual/dmi/id/board_vendor")
    PRODUCT_VERSION = _read_text("/sys/devices/virtual/dmi/id/product_version")
    logger.info(
        f"CPU_ID: {CPU_ID}, PRODUCT_NAME: {PRODUCT_NAME}, PRODUCT_VERSION: {PRODUCT_VERSION}"
    )
except Exception as e:
    logger.error(f"Failed to read device info: {e}", exc_info=True)


VERIFY_YML = False


def load_yaml(file_path: str, chk_schema=None) -> dict:
    with open(file_path, "r") as f:
        data = yaml.safe_load(f)

    if chk_schema is not None and VERIFY_YML:
        try:
            from jsonschema import validate

            validate(instance=data, schema=chk_schema)
        except Exception as e:
            logger.error(f"Config validation failed for {file_path}: {e}")
            return {}
    return data or {}


def get_all_hwmon_fans() -> dict:
    if not os.path.exists(HWMON_SCHEMA):
        return {}
    with open(HWMON_SCHEMA, "r") as f:
        hwmon_schema = json.load(f)

    fans_confs = {}
    for config_path in sorted(HWMON_CONFS):
        data = load_yaml(config_path, hwmon_schema)
        if not data:
            continue
        name = data.get("hwmon_name")
        if name is not None:
            fans_confs[name] = data.get("fans", [])
    return fans_confs


def get_device_ec_fans(p_name: str, p_version: str) -> list:
    if not os.path.exists(EC_SCHEMA):
        return []
    with open(EC_SCHEMA, "r") as f:
        ec_schema = json.load(f)

    ec_config_map = {}
    for config_path in sorted(EC_CONFS):
        data = load_yaml(config_path, ec_schema)
        if not data:
            continue
        names = data.get("product_name")
        if not isinstance(names, list):
            names = []
        versions = data.get("product_version")
        if not isinstance(versions, list):
            versions = []
        for name in names:
            ec_config_map.setdefault(name, []).append(
                {"fans": data.get("fans", []), "product_version": versions}
            )

    confs_with_version = []
    confs_without_version = []

    for conf in ec_config_map.get(p_name, []):
        logger.info(f"Matched EC config for {p_name}: {conf}")
        if conf["product_version"] and p_version in conf["product_version"]:
            confs_with_version.append(conf)
        elif not conf["product_version"]:
            confs_without_version.append(conf)

    if confs_with_version:
        return confs_with_version[0]["fans"]
    if confs_without_version:
        return confs_without_version[0]["fans"]
    return []


FAN_HWMON_LIST = {}
FAN_EC_CONFIG = []

try:
    FAN_HWMON_LIST = get_all_hwmon_fans()
    FAN_EC_CONFIG = get_device_ec_fans(PRODUCT_NAME, PRODUCT_VERSION)
    logger.info(f"FAN_EC_CONFIG: {FAN_EC_CONFIG}")
except Exception as e:
    logger.error(f"Failed to load fan configs: {e}", exc_info=True)
