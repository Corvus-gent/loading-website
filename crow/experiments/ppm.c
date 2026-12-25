/* A bounded order-3 escape/backoff predictor for public, offline experiments. */
#include <math.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

enum { ALPHABET = 256, ORDERS = 3, SLOTS = 96, FOLLOWERS = 4, INPUT_LIMIT = 65536 };

typedef struct {
    uint32_t key;
    uint16_t count[FOLLOWERS];
    unsigned char symbol[FOLLOWERS];
} Context;

typedef struct {
    Context context[ORDERS][SLOTS];
    uint32_t unigram[ALPHABET];
    uint32_t total;
} Model;

typedef struct {
    unsigned char data[INPUT_LIMIT + 1];
    size_t size;
} Corpus;

static Corpus train_corpus, test_corpus;
static Model model;

static int load(const char *path, Corpus *corpus) {
    FILE *stream = fopen(path, "rb");
    if (!stream) return 0;
    corpus->size = fread(corpus->data, 1, sizeof(corpus->data), stream);
    int ok = !ferror(stream) && corpus->size > 0 && corpus->size <= INPUT_LIMIT;
    return fclose(stream) == 0 && ok;
}

static uint32_t context_key(const unsigned char *position, size_t order) {
    uint32_t key = 1;
    for (size_t offset = order; offset > 0; --offset) {
        key = (key << 8) | position[-(ptrdiff_t)offset];
    }
    return key;
}

static Context *slot(Model *state, size_t order, uint32_t key) {
    uint32_t mixed = (key ^ (key >> 12)) * UINT32_C(2654435761);
    return &state->context[order - 1][(mixed >> 16) % SLOTS];
}

static void learn(Model *state, const Corpus *corpus) {
    for (size_t i = 0; i < corpus->size; ++i) {
        unsigned char symbol = corpus->data[i];
        ++state->unigram[symbol];
        ++state->total;
        for (size_t order = 1; order <= ORDERS && order <= i; ++order) {
            uint32_t key = context_key(&corpus->data[i], order);
            Context *entry = slot(state, order, key);
            if (entry->key != key) *entry = (Context){ .key = key };

            size_t choice = 0;
            for (size_t j = 0; j < FOLLOWERS; ++j) {
                if (entry->count[j] && entry->symbol[j] == symbol) {
                    choice = j;
                    break;
                }
                if (entry->count[j] < entry->count[choice]) choice = j;
            }
            if (entry->symbol[choice] != symbol) {
                entry->symbol[choice] = symbol;
                entry->count[choice] = 0;
            }
            if (entry->count[choice] < UINT16_MAX) ++entry->count[choice];
        }
    }
}

static double probability(Model *state, const Corpus *corpus, size_t index, size_t order) {
    unsigned char symbol = corpus->data[index];
    if (order > index) order = index;
    double backoff = 1.0;
    for (; order > 0; --order) {
        uint32_t key = context_key(&corpus->data[index], order);
        const Context *entry = slot(state, order, key);
        if (entry->key != key) continue;

        uint32_t total = 0, distinct = 0, match = 0;
        for (size_t i = 0; i < FOLLOWERS; ++i) {
            total += entry->count[i];
            distinct += entry->count[i] > 0;
            if (entry->symbol[i] == symbol) match += entry->count[i];
        }
        if (!distinct) continue;
        if (match) return backoff * match / (total + distinct);
        backoff *= (double)distinct / (total + distinct);
    }
    return backoff * (state->unigram[symbol] + 1.0) / (state->total + ALPHABET);
}

static void measure(Model *state, const Corpus *corpus, size_t order) {
    const size_t rounds = 2000;
    double bits = 0;
    clock_t start = clock();
    for (size_t iteration = 0; iteration < rounds; ++iteration) {
        for (size_t i = 0; i < corpus->size; ++i) {
            bits -= log2(probability(state, corpus, i, order));
        }
    }
    double seconds = (clock() - start) / (double)CLOCKS_PER_SEC;
    double bytes = (double)rounds * corpus->size;
    printf("%zu\t%.5f\t%.2f\n", order, bits / bytes, bytes / (seconds * 1000000.0));
}

int main(int argc, char **argv) {
    if (argc != 3 || !load(argv[1], &train_corpus) || !load(argv[2], &test_corpus)) {
        fputs("usage: ppm TRAIN_BYTES TEST_BYTES (1 to 65536 bytes each)\n", stderr);
        return 2;
    }
    learn(&model, &train_corpus);
    printf("model_bytes\t%zu\norder\testimated_bits_per_byte\tmegabytes_per_cpu_second\n", sizeof(model));
    measure(&model, &test_corpus, 0);
    measure(&model, &test_corpus, ORDERS);
    return 0;
}
