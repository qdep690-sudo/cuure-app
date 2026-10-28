from datetime import date as DateType
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

DayMode = Literal["scheduled", "full_busy", "leave"]
SlotStatus = Literal["available", "busy", "booked"]
SlotSource = Literal["weekly", "custom"]


class WeeklySlotIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    time: str = Field(min_length=1, max_length=20)
    enabled: bool = True


class WeeklySlotOut(BaseModel):
    id: str
    weekday: int
    time: str
    group: str
    enabled: bool


class WeeklyScheduleIn(BaseModel):
    slots: List[WeeklySlotIn]


class WeeklyScheduleOut(BaseModel):
    doctor_id: str
    slots: List[WeeklySlotOut]


class DaySlotOut(BaseModel):
    id: Optional[str] = None
    time: str
    group: str
    status: SlotStatus
    source: SlotSource
    booking_id: Optional[int] = None


class DayScheduleOut(BaseModel):
    doctor_id: str
    date: DateType
    day_mode: DayMode
    slots: List[DaySlotOut]


class AddDaySlotIn(BaseModel):
    date: DateType
    time: str = Field(min_length=1, max_length=20)


class AddDayRangeIn(BaseModel):
    date: DateType
    from_time: str = Field(min_length=1, max_length=20)
    to_time: str = Field(min_length=1, max_length=20)
    step_minutes: int = Field(default=30, ge=5, le=240)
    replace: bool = False


class UpdateDaySlotIn(BaseModel):
    status: Optional[SlotStatus] = None
    time: Optional[str] = Field(default=None, min_length=1, max_length=20)


class DayModeIn(BaseModel):
    date: DateType
    mode: DayMode


class MonthDateSummary(BaseModel):
    has_availability: bool
    day_mode: DayMode
    has_bookings: bool
    is_custom: bool


class MonthSummaryOut(BaseModel):
    doctor_id: str
    year: int
    month: int
    dates: Dict[str, MonthDateSummary]
