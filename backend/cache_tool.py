from cachetools import TTLCache
import time

class Cache:
    """Simple wrapper around cachetools.TTLCache"""
    
    def __init__(self, ttl: int = 3600, maxsize: int = 1000):
        self.cache = TTLCache(maxsize=maxsize, ttl=ttl)
        
    def get(self, key: str):
        """Get value from cache"""
        return self.cache.get(key)
        
    def set(self, key: str, value: str):
        """Set value in cache"""
        self.cache[key] = value

    def delete(self, key: str):
        """Delete a value from cache (no-op if key not found)"""
        self.cache.pop(key, None)
