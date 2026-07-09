#!/bin/bash
export GOTRUE_DB_DRIVER=postgres
export DB_NAMESPACE=auth
export DATABASE_URL="postgres://app:app@localhost:5432/device_ledger?sslmode=disable&search_path=auth"
export GOTRUE_JWT_SECRET="local-dev-jwt-secret-please-change-32chars"
export GOTRUE_JWT_EXP=3600
export GOTRUE_JWT_AUD="authenticated"
export GOTRUE_JWT_DEFAULT_GROUP_NAME="authenticated"
export API_EXTERNAL_URL="http://localhost:9999"
export GOTRUE_SITE_URL="http://localhost:5173"
export GOTRUE_DISABLE_SIGNUP=false
export GOTRUE_MAILER_AUTOCONFIRM=true
export PORT=9999
exec /usr/local/bin/gotrue serve
