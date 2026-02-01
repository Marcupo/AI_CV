# Test Database Connection
import psycopg2
from config import settings

def test_connection():
    """Test database connection"""
    try:
        conn = psycopg2.connect(settings.DATABASE_URL)
        print("Database connection successful!")
        conn.close()
    except Exception as e:
        print(f"Database connection failed: {e}")

if __name__ == "__main__":
    test_connection()