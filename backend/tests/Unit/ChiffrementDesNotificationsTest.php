<?php

namespace Tests\Unit;

use Minishlink\WebPush\ContentEncoding;
use Minishlink\WebPush\Encryption;
use Minishlink\WebPush\VAPID;
use PHPUnit\Framework\TestCase;

/**
 * Les notifications reposent sur des paquets de cryptographie que l'audit de sécurité fait
 * changer souvent. S'ils cessent de s'entendre, l'envoi échoue en silence : on le voit ici.
 */
class ChiffrementDesNotificationsTest extends TestCase
{
    public function test_une_notification_se_signe_et_se_chiffre(): void
    {
        [$publique, $privee] = $this->cles();
        [$abonne] = $this->cles();
        $base64 = fn (string $octets) => rtrim(strtr(base64_encode($octets), '+/', '-_'), '=');

        $entetes = VAPID::getVapidHeaders('https://push.example', 'mailto:essai@example.org', $publique, $privee, ContentEncoding::aes128gcm);
        $this->assertStringStartsWith('vapid t=', $entetes['Authorization']);

        $chiffre = Encryption::encrypt('Bonjour', $base64($abonne), $base64(random_bytes(16)), ContentEncoding::aes128gcm);
        $this->assertNotSame('', $chiffre['cipherText']);
        $this->assertStringNotContainsString('Bonjour', $chiffre['cipherText']);
    }

    /** @return array{string, string} */
    private function cles(): array
    {
        $cle = @openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        if ($cle === false) {
            $this->markTestSkipped('OpenSSL est sans fichier de configuration sur ce poste.');
        }

        $ec = openssl_pkey_get_details($cle)['ec'];
        $sur32 = fn (string $octets) => str_pad($octets, 32, "\0", STR_PAD_LEFT);

        return ["\x04".$sur32($ec['x']).$sur32($ec['y']), $sur32($ec['d'])];
    }
}
