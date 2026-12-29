# Stand-in for g2p_en, which the IIT Madras text code imports for English words.
# Malayalam reels need none of it, and the real package downloads extra data at import.
class G2p:
    def __call__(self, word):
        return list(word)
