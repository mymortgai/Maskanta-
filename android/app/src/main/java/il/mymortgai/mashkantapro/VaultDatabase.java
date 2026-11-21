package il.mymortgai.mashkantapro;

import android.content.ContentValues;
import android.content.Context;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class VaultDatabase extends SQLiteOpenHelper {
    private static final String KEY_ALIAS = "mashkanta-vault-v1";
    private static final String CIPHER = "AES/GCM/NoPadding";
    private static final byte[] AAD = KEY_ALIAS.getBytes(StandardCharsets.UTF_8);

    VaultDatabase(Context context) {
        super(context, "mashkanta-vault.db", null, 1);
    }

    @Override
    public void onConfigure(SQLiteDatabase db) {
        try (var cursor = db.rawQuery("PRAGMA secure_delete = ON", null)) {
            cursor.moveToFirst();
        }
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE vault (id INTEGER PRIMARY KEY CHECK (id = 1), iv BLOB NOT NULL, payload BLOB NOT NULL)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int from, int to) {
        throw new IllegalStateException("Unsupported vault schema migration");
    }

    private SecretKey key(boolean create) throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        SecretKey secret = (SecretKey) keyStore.getKey(KEY_ALIAS, null);
        if (secret != null) return secret;
        if (!create) throw new GeneralSecurityException("Vault key missing");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUnlockedDeviceRequired(true)
            .build());
        return generator.generateKey();
    }

    String read() throws Exception {
        try (var cursor = getReadableDatabase().rawQuery("SELECT iv, payload FROM vault WHERE id = 1", null)) {
            if (!cursor.moveToFirst()) return null;
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, cursor.getBlob(0)));
            cipher.updateAAD(AAD);
            return new String(cipher.doFinal(cursor.getBlob(1)), StandardCharsets.UTF_8);
        }
    }

    void write(String text) throws Exception {
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.ENCRYPT_MODE, key(true));
        cipher.updateAAD(AAD);
        ContentValues row = new ContentValues();
        row.put("id", 1);
        row.put("iv", cipher.getIV());
        row.put("payload", cipher.doFinal(text.getBytes(StandardCharsets.UTF_8)));
        if (getWritableDatabase().insertWithOnConflict("vault", null, row, SQLiteDatabase.CONFLICT_REPLACE) == -1) {
            throw new IllegalStateException("Vault write failed");
        }
    }

    void clear() {
        getWritableDatabase().delete("vault", null, null);
    }
}
