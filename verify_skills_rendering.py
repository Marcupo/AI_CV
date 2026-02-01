
import sys
import os

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from models import CVData, ExperienceEntry, SkillCategory
from pdf_generator import TypstPDFGenerator

def test_rendering():
    print("Initializing CVData with structured skills...")
    try:
        cv_data = CVData(
            title="Senior DevOps Engineer",
            usp="Expert in Cloud Native Transformations",
            summary="Experienced DevOps engineer...",
            experiences=[
                ExperienceEntry(
                    title="DevOps Lead",
                    company="Tech Corp",
                    date_range="2020-Present",
                    description_bullets=["Led migration to Kubernetes"]
                )
            ],
            skills=[
                SkillCategory(
                    category="System Administration",
                    items=["Linux administration mastery", "Windows Server configuration"]
                ),
                SkillCategory(
                    category="CI/CD",
                    items=["GitLab CI pipeline optimization", "Jenkins automation"]
                )
            ],
            ats_compatibility_score=95,
            job_keywords=["Kubernetes", "Linux"]
        )
        print("✅ CVData instantiated successfully.")
    except Exception as e:
        print(f"❌ Failed to instantiate CVData: {e}")
        return

    print("Testing HTML rendering...")
    try:
        generator = TypstPDFGenerator(storage_path="./backend/storage")
        # Initialize rendering with the template rendering method
        html_content = generator._create_html_content_from_template(cv_data)
        
        if "Linux administration mastery" in html_content and "System Administration" in html_content:
             print("✅ HTML rendering contains skill categories and items.")
        else:
             print("❌ HTML rendering missing skill data.")
             print(html_content[:500]) # Print start of content for debug
             
    except Exception as e:
        print(f"❌ Rendering failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_rendering()
