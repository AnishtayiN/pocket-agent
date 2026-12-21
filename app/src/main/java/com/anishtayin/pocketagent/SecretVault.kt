package com.anishtayin.pocketagent

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Keystore-backed AES/GCM encryption for the user's API key (v9.12.0).
 *
 * The key lives in the Android Keystore (hardware-backed where available),
 * so the produced ciphertext can only be decrypted by THIS app on THIS
 * device — no plaintext API key ever sits on disk. Values are persisted
 * as "enc:" + base64(iv) + ":" + base64(ciphertext).
 *
 * If the Keystore is unavailable (exotic ROM), encryption silently falls
 * back to the previous plaintext storage so the app keeps working — no
 * worse than the pre-9.12.0 behaviour, and never data loss.
 */
object SecretVault {

    private const val KEYSTORE = "AndroidKeyStore"
    private const val ALIAS = "pocket_agent_secrets_key"
    private const val TRANSFORM = "AES/GCM/NoPadding"
    private const val GCM_TAG_BITS = 128
    private const val PREFIX = "enc:"

    @Volatile
    private var initialized = false

    private fun ensureKey(): Boolean {
        if (initialized) return true
        synchronized(this) {
            if (initialized) return true
            try {
                val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
                if (!ks.containsAlias(ALIAS)) {
                    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
                    gen.init(
                        KeyGenParameterSpec.Builder(
                            ALIAS,
                            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                        )
                            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                            .setKeySize(256)
                            .build()
                    )
                    gen.generateKey()
                }
                initialized = true
                return true
            } catch (e: Exception) {
                return false
            }
        }
    }

    private fun key(): SecretKey? = try {
        val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)
    } catch (e: Exception) {
        null
    }

    /** Encrypt [plain] into a self-contained "enc:..." value (plaintext fallback). */
    fun encrypt(plain: String): String {
        if (plain.isBlank() || !ensureKey()) return plain
        return try {
            val c = Cipher.getInstance(TRANSFORM)
            c.init(Cipher.ENCRYPT_MODE, key())
            val iv = c.iv
            val ct = c.doFinal(plain.toByteArray(Charsets.UTF_8))
            PREFIX + Base64.encodeToString(iv, Base64.NO_WRAP) + ":" +
                Base64.encodeToString(ct, Base64.NO_WRAP)
        } catch (e: Exception) {
            plain
        }
    }

    /** Decrypt an "enc:..." value; returns null on failure (never throws).
     *  Legacy plaintext (no "enc:" prefix) is returned as-is so old keys
     *  keep working and migrate on the next write. */
    fun decrypt(value: String): String? {
        if (!value.startsWith(PREFIX)) return value
        if (!ensureKey()) return null
        return try {
            val body = value.removePrefix(PREFIX)
            val sep = body.indexOf(':')
            if (sep <= 0) return null
            val iv = Base64.decode(body.substring(0, sep), Base64.NO_WRAP)
            val ct = Base64.decode(body.substring(sep + 1), Base64.NO_WRAP)
            val c = Cipher.getInstance(TRANSFORM)
            c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(GCM_TAG_BITS, iv))
            c.doFinal(ct).toString(Charsets.UTF_8)
        } catch (e: Exception) {
            null
        }
    }
}
