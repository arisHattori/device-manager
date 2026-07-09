from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

Role = Literal["admin", "member", "external"]
DeviceCategory = Literal["smartphone", "tablet", "pc", "printer", "peripheral"]
DeviceStatus = Literal["available", "lending", "retired"]

DEVICE_CODE_PATTERN = r"^[A-Z]{1,5}-[0-9]{3,}$"

# OS関連フィールドを表示するカテゴリ (4-3, 7-3)
OS_FIELD_CATEGORIES: set[DeviceCategory] = {"smartphone", "tablet", "pc"}


# ---------------------------------------------------------------- groups ---

class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    sort_order: int = Field(default=0, ge=0, le=100000)


class GroupUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    sort_order: int | None = Field(default=None, ge=0, le=100000)


class GroupOut(BaseModel):
    id: UUID
    name: str
    description: str | None
    sort_order: int
    created_at: datetime


# ----------------------------------------------------------------- users ---

class UserUpdate(BaseModel):
    """利用者管理画面: role・所属グループの変更のみ admin が行える。"""

    role: Role | None = None
    group_id: UUID | None = None


class UserOut(BaseModel):
    id: UUID
    email: str
    name: str
    role: Role
    group_id: UUID | None
    created_at: datetime


# --------------------------------------------------------------- devices ---

class DeviceCreate(BaseModel):
    device_code: str | None = Field(default=None, pattern=DEVICE_CODE_PATTERN)
    name: str | None = Field(default=None, max_length=200)
    category: DeviceCategory
    manufacturer: str | None = Field(default=None, max_length=200)
    model: str | None = Field(default=None, max_length=200)
    os_type: str | None = Field(default=None, max_length=100)
    os_version: str | None = Field(default=None, max_length=100)

    def normalized(self) -> "DeviceCreate":
        """プリンター・周辺機器はOS関連項目を持たない (7-3)。"""
        if self.category in OS_FIELD_CATEGORIES:
            return self
        return self.model_copy(update={"os_type": None, "os_version": None})


class DeviceUpdate(BaseModel):
    device_code: str | None = Field(default=None, pattern=DEVICE_CODE_PATTERN)
    name: str | None = Field(default=None, max_length=200)
    category: DeviceCategory | None = None
    manufacturer: str | None = Field(default=None, max_length=200)
    model: str | None = Field(default=None, max_length=200)
    os_type: str | None = Field(default=None, max_length=100)
    os_version: str | None = Field(default=None, max_length=100)
    status: DeviceStatus | None = None


class DeviceOut(BaseModel):
    id: UUID
    device_code: str
    name: str | None
    category: DeviceCategory
    manufacturer: str | None
    model: str | None
    os_type: str | None
    os_version: str | None
    status: DeviceStatus
    created_at: datetime
    current_borrower_id: UUID | None = None
    current_borrower_name: str | None = None
    due_date: date | None = None


# ----------------------------------------------------------------- loans ---

class LoanCreate(BaseModel):
    user_id: UUID | None = Field(
        default=None, description="貸出先。省略時は自分宛 (利用者向けQR貸出フロー)"
    )
    due_date: date | None = None


class LoanOut(BaseModel):
    id: UUID
    device_id: UUID
    user_id: UUID
    borrowed_at: datetime
    due_date: date | None
    returned_at: datetime | None


# ------------------------------------------------------------ os_support ---

class OsSupportCreate(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    manufacturer: str = Field(min_length=1, max_length=200)
    model_name: str = Field(min_length=1, max_length=200)
    os_type: str | None = Field(default=None, max_length=100)
    supported_os_versions: list[str] = Field(default_factory=list, max_length=50)
    latest_os_version: str | None = Field(default=None, max_length=50)
    support_end_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)


class OsSupportUpdate(OsSupportCreate):
    manufacturer: str | None = Field(default=None, min_length=1, max_length=200)
    model_name: str | None = Field(default=None, min_length=1, max_length=200)


class OsSupportOut(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    id: UUID
    manufacturer: str
    model_name: str
    os_type: str | None
    supported_os_versions: list[str]
    latest_os_version: str | None
    support_end_date: date | None
    notes: str | None


# --------------------------------------------------------------- settings ---

SETTINGS_LABELS_JA: dict[str, str] = {
    "max_loan_days": "貸出上限日数",
    "return_reminder_days": "返却リマインド日数",
    "allow_external_borrow": "社外利用者への貸出可否",
    "auto_refresh_interval": "ダッシュボード自動更新間隔",
}


class SettingOut(BaseModel):
    key: str
    value: bool | int | str
    description: str | None
    label_ja: str


class SettingsUpdate(BaseModel):
    max_loan_days: int | None = Field(default=None, ge=1, le=365)
    return_reminder_days: int | None = Field(default=None, ge=0, le=365)
    allow_external_borrow: bool | None = None
    auto_refresh_interval: int | None = Field(default=None, ge=10, le=3600)


# ------------------------------------------------------------- dashboard ---

class DashboardSummary(BaseModel):
    total_devices: int
    lending_devices: int
    available_devices: int
    overdue_devices: int
    category_breakdown: list[dict]
    monthly_loans: list[dict]
    group_lending_breakdown: list[dict]
