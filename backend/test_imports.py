import warnings
import sys

# Filter warnings to ensure we capture them if they happen
warnings.simplefilter('always')

print("--- Testing Imports ---")
try:
    import instructor
    print(f"Instructor version: {instructor.__version__}")
except ImportError as e:
    print(f"Instructor import failed: {e}")

try:
    import google.generativeai
    print("google.generativeai is present")
except ImportError:
    print("google.generativeai is NOT present")

try:
    import google.genai
    print("google.genai is present")
except ImportError:
    print("google.genai is NOT present")

print("--- End Test ---")
