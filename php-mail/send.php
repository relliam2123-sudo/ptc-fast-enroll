<?php
// Sends one email with PHPMailer. Node passes the message as JSON on stdin, so the SMTP password never appears in a command line.
require __DIR__ . '/PHPMailer/src/Exception.php';
require __DIR__ . '/PHPMailer/src/PHPMailer.php';
require __DIR__ . '/PHPMailer/src/SMTP.php';
use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

$in = json_decode(stream_get_contents(STDIN), true);
$m = new PHPMailer(true);
try {
    $m->isSMTP();
    $m->Host = $in['host'];
    $m->SMTPAuth = true;
    $m->Username = $in['user'];
    $m->Password = $in['pass'];
    $m->Port = (int)$in['port'];
    $m->SMTPSecure = $m->Port === 465 ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
    $m->CharSet = 'UTF-8';
    $m->setFrom($in['user'], $in['from_name']);
    $m->addAddress($in['to']);
    $m->Subject = $in['subject'];
    $m->Body = $in['text'];
    $m->isHTML(false);
    $m->send();
    exit(0);
} catch (Exception $e) {
    fwrite(STDERR, $m->ErrorInfo);
    exit(1);
}
