// يوقّع APK بمفتاح مدار الدائم على هذا الجهاز، ثم يتحقق منه. المفتاح لا يغادر الهاتف.
// يشغّله scripts/sign-apk.sh. مباشرة: java -cp apksig.jar Sign.java in.apk out.apk madar.p12 password.txt
import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import com.android.apksig.KeyConfig;
import com.android.apksig.apk.ApkUtils;
import com.android.apksig.util.DataSources;

import java.io.File;
import java.io.FileInputStream;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.HexFormat;
import java.util.List;

public class Sign {
    public static void main(String[] a) throws Exception {
        File in = new File(a[0]), out = new File(a[1]);
        char[] pw = Files.readString(Path.of(a[3])).trim().toCharArray();
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (FileInputStream f = new FileInputStream(a[2])) { ks.load(f, pw); }
        PrivateKey key = (PrivateKey) ks.getKey("madar", pw);
        X509Certificate cert = (X509Certificate) ks.getCertificate("madar");
        ApkSigner.SignerConfig signer = new ApkSigner.SignerConfig.Builder("madar", new KeyConfig.Jca(key), List.of(cert)).build();
        new ApkSigner.Builder(List.of(signer))
                .setInputApk(in).setOutputApk(out)
                .setV1SigningEnabled(true).setV2SigningEnabled(true).setV3SigningEnabled(true)
                .setOtherSignersSignaturesPreserved(false)
                .build().sign();

        ApkVerifier.Result r = new ApkVerifier.Builder(out).build().verify();
        if (!r.isVerified()) { r.getErrors().forEach(e -> System.err.println("ERROR " + e)); System.exit(1); }
        String want = HexFormat.ofDelimiter(":").withUpperCase().formatHex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()));
        for (X509Certificate c : r.getSignerCertificates()) {
            String got = HexFormat.ofDelimiter(":").withUpperCase().formatHex(MessageDigest.getInstance("SHA-256").digest(c.getEncoded()));
            if (!got.equals(want)) { System.err.println("ERROR another signer " + got); System.exit(1); }
        }
        if (r.getSignerCertificates().size() != 1) { System.err.println("ERROR signers " + r.getSignerCertificates().size()); System.exit(1); }
        try (RandomAccessFile f = new RandomAccessFile(out, "r")) {
            var apk = DataSources.asDataSource(f);
            var mf = ApkUtils.getAndroidManifest(apk);
            System.out.println("package " + ApkUtils.getPackageNameFromBinaryAndroidManifest(mf.duplicate())
                    + " versionCode " + ApkUtils.getLongVersionCodeFromBinaryAndroidManifest(mf.duplicate())
                    + " minSdk " + ApkUtils.getMinSdkVersionFromBinaryAndroidManifest(mf.duplicate()));
        }
        System.out.println("signed v1=" + r.isVerifiedUsingV1Scheme() + " v2=" + r.isVerifiedUsingV2Scheme() + " v3=" + r.isVerifiedUsingV3Scheme());
        System.out.println("cert " + want);
    }
}
