
$file = "app.py"

$content = Get-Content $file -Raw

$old = @'
            db.session.add(resume_analysis)
            db.session.commit()
'@

$new = @'
            db.session.add(resume_analysis)

            # Log successful resume upload
            db.session.add(ActivityLog(
                user_id=user.id,
                event_type="resume_uploaded",
                description="Resume uploaded and analyzed successfully.",
                ip_address=request.remote_addr,
                user_agent=request.headers.get("User-Agent"),
                metadata_json={
                    "resume_id": resume.id,
                    "filename": original_filename[:255],
                    "file_type": resume.file_type
                }
            ))

            db.session.commit()
'@

if (-not $content.Contains($old)) {
    Write-Host "ERROR: Target code not found. No changes made."
    exit 1
}

$content = $content.Replace($old, $new)

Set-Content -Path $file -Value $content -Encoding utf8

Write-Host "SUCCESS: Resume activity logging added."
