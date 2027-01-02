#include <CommonCrypto/CommonCryptor.h>
#include <CommonCrypto/CommonHMAC.h>
#include <CommonCrypto/CommonKeyDerivation.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

#define ITERATIONS 600000
#define MIN_ROUNDS 210000
#define SALT_LEN 16
#define DK_LEN 32

static int read_all(unsigned char **out, size_t *len) {
  size_t cap = 256;
  size_t n = 0;
  unsigned char *buf = malloc(cap);
  if (!buf) return -1;
  int c;
  while ((c = getchar()) != EOF) {
    if (n + 1 >= cap) {
      cap *= 2;
      unsigned char *next = realloc(buf, cap);
      if (!next) {
        free(buf);
        return -1;
      }
      buf = next;
    }
    buf[n++] = (unsigned char)c;
  }
  *out = buf;
  *len = n;
  return 0;
}

static void to_hex(const unsigned char *in, size_t n, char *out) {
  static const char *hexd = "0123456789abcdef";
  for (size_t i = 0; i < n; i++) {
    out[i * 2] = hexd[in[i] >> 4];
    out[i * 2 + 1] = hexd[in[i] & 0x0f];
  }
  out[n * 2] = 0;
}

static int from_hex(const char *text, unsigned char *out, size_t n) {
  if (strlen(text) < n * 2) return -1;
  for (size_t i = 0; i < n; i++) {
    unsigned int byte;
    if (sscanf(text + (i * 2), "%2x", &byte) != 1) return -1;
    out[i] = (unsigned char)byte;
  }
  return 0;
}

static int derive(const unsigned char *password, size_t pw_len, const unsigned char *salt, int rounds, unsigned char *dk) {
  CCCryptorStatus status = CCKeyDerivationPBKDF(
    kCCPBKDF2,
    (const char *)password,
    pw_len,
    salt,
    SALT_LEN,
    kCCPRFHmacAlgSHA256,
    rounds,
    dk,
    DK_LEN
  );
  return status == kCCSuccess ? 0 : -1;
}

static int cmd_hash(void) {
  unsigned char *password = NULL;
  size_t pw_len = 0;
  if (read_all(&password, &pw_len) != 0 || pw_len == 0) return 1;
  unsigned char salt[SALT_LEN];
  FILE *random = fopen("/dev/urandom", "rb");
  if (!random || fread(salt, 1, SALT_LEN, random) != SALT_LEN) {
    if (random) fclose(random);
    free(password);
    return 1;
  }
  fclose(random);
  unsigned char dk[DK_LEN];
  if (derive(password, pw_len, salt, ITERATIONS, dk) != 0) {
    free(password);
    return 1;
  }
  free(password);
  char salt_hex[SALT_LEN * 2 + 1];
  char dk_hex[DK_LEN * 2 + 1];
  to_hex(salt, SALT_LEN, salt_hex);
  to_hex(dk, DK_LEN, dk_hex);
  printf("pbkdf2-sha256:%d:%s:%s\n", ITERATIONS, salt_hex, dk_hex);
  return 0;
}

static int cmd_verify(const char *stored) {
  unsigned char *password = NULL;
  size_t pw_len = 0;
  if (read_all(&password, &pw_len) != 0 || pw_len == 0) return 1;
  int rounds = 0;
  char salt_hex[SALT_LEN * 2 + 1];
  char dk_hex[DK_LEN * 2 + 1];
  if (sscanf(stored, "pbkdf2-sha256:%d:%32s:%64s", &rounds, salt_hex, dk_hex) != 3 || rounds < MIN_ROUNDS || rounds > ITERATIONS) {
    free(password);
    return 1;
  }
  unsigned char salt[SALT_LEN];
  unsigned char expected[DK_LEN];
  unsigned char actual[DK_LEN];
  if (from_hex(salt_hex, salt, SALT_LEN) != 0 || from_hex(dk_hex, expected, DK_LEN) != 0) {
    free(password);
    return 1;
  }
  if (derive(password, pw_len, salt, rounds, actual) != 0) {
    free(password);
    return 1;
  }
  free(password);
  unsigned char diff = 0;
  for (size_t i = 0; i < DK_LEN; i++) diff |= (unsigned char)(actual[i] ^ expected[i]);
  return diff == 0 ? 0 : 1;
}

static int cmd_mac(void) {
  char pepper_hex[65];
  char email[320];
  if (scanf("%64s %319s", pepper_hex, email) != 2) return 1;
  unsigned char pepper[32];
  if (from_hex(pepper_hex, pepper, 32) != 0) return 1;
  unsigned char mac[CC_SHA256_DIGEST_LENGTH];
  CCHmac(kCCHmacAlgSHA256, pepper, 32, email, strlen(email), mac);
  char mac_hex[CC_SHA256_DIGEST_LENGTH * 2 + 1];
  to_hex(mac, CC_SHA256_DIGEST_LENGTH, mac_hex);
  printf("%s\n", mac_hex);
  return 0;
}

int main(int argc, char **argv) {
  if (argc == 2 && strcmp(argv[1], "hash") == 0) return cmd_hash();
  if (argc == 3 && strcmp(argv[1], "verify") == 0) return cmd_verify(argv[2]);
  if (argc == 2 && strcmp(argv[1], "mac") == 0) return cmd_mac();
  return 2;
}
