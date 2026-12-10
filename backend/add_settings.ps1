
$path = Join-Path $PSScriptRoot "app.py"
$content = Get-Content $path -Raw

if ($content -match "def admin_get_settings") {
    Write-Host "Settings API already exists. No changes made."
    exit
}

$marker = "# SECURE AUTHENTICATION API"

if (-not $content.Contains($marker)) {
    Write-Host "Marker not found. No changes made."
    exit
}

$settingsCode = @'

# =========================================================
# ADMIN WEBSITE SETTINGS API
# =========================================================

@app.route("/api/admin/settings", methods=["GET"])
@admin_required
def admin_get_settings():
    try:
        settings = WebsiteSetting.query.order_by(
            WebsiteSetting.setting_key.asc()
        ).all()

        result = [{
            "id": setting.id,
            "key": setting.setting_key,
            "value": setting.setting_value,
            "updated_at": setting.updated_at.isoformat() if setting.updated_at else None
        } for setting in settings]

        return jsonify({"success": True, "settings": result}), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin settings retrieval failed")
        return jsonify({
            "success": False,
            "message": "Could not load website settings."
        }), 500


@app.route("/api/admin/settings", methods=["PUT"])
@admin_required
def admin_update_setting():
    data = request.get_json(silent=True) or {}

    key = data.get("key")

    if not isinstance(key, str) or not key.strip() or len(key.strip()) > 120:
        return jsonify({
            "success": False,
            "message": "A valid setting key is required."
        }), 400

    if "value" not in data:
        return jsonify({
            "success": False,
            "message": "Setting value is required."
        }), 400

    key = key.strip()
    value = data["value"]

    try:
        setting = WebsiteSetting.query.filter_by(setting_key=key).first()

        if setting:
            setting.setting_value = value
            setting.updated_at = datetime.now(timezone.utc)
            message = "Website setting updated successfully."
        else:
            setting = WebsiteSetting(
                setting_key=key,
                setting_value=value
            )
            db.session.add(setting)
            message = "Website setting created successfully."

        db.session.commit()

        return jsonify({
            "success": True,
            "message": message,
            "setting": {
                "id": setting.id,
                "key": setting.setting_key,
                "value": setting.setting_value,
                "updated_at": setting.updated_at.isoformat() if setting.updated_at else None
            }
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin settings update failed")
        return jsonify({
            "success": False,
            "message": "Could not save website setting."
        }), 500

'@

$updatedContent = $content.Replace(
    $marker,
    $settingsCode + "`r`n" + $marker
)

Set-Content -Path $path -Value $updatedContent -Encoding utf8

Write-Host "Website Settings API inserted successfully."
