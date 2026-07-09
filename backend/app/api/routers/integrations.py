from fastapi import APIRouter, Depends

from app.core.security import CurrentUser, require_admin

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("/status")
async def integrations_status(_: CurrentUser = Depends(require_admin)):
    """MDM(Jamf/Intune)連携のプレースホルダー。実処理は一切実装しない (絶対に守ること 1)。"""
    return {
        "jamf": {"status": "not_configured", "label": "Jamf Pro"},
        "intune": {"status": "not_configured", "label": "Microsoft Intune"},
    }
