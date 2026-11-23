PHPMailer setup (optional, used for OTP codes and all other emails)

1. Download PHPMailer: https://github.com/PHPMailer/PHPMailer  ->  Code  ->  Download ZIP
2. Unzip it and copy its "src" folder into this folder so you have:
     php-mail/PHPMailer/src/PHPMailer.php
     php-mail/PHPMailer/src/SMTP.php
     php-mail/PHPMailer/src/Exception.php
3. Make sure config.local.json has your smtp settings (Gmail needs an App Password)
   and "phpPath" points to XAMPP's php.exe (default C:\xampp\php\php.exe).
4. Restart the server. The info command shows "PHPMailer" when it is active.

If these files are missing the server uses Nodemailer instead, so email still works.
