import re
import pandas as pd
from typing import Any, Text, Dict, List, Optional
from rasa_sdk import Action, Tracker
from rasa_sdk.executor import CollectingDispatcher

# Other ways visitors refer to a person in resume.csv (all lowercase).
NAME_ALIASES = {
    "number 2": "matt",
    "matthew": "matt",
    "matt page": "matt",
    "matthew page": "matt",
}


def normalize_name(raw: Optional[Text]) -> Text:
    """'Matt', 'matt's', 'Matt’s', 'matts', 'MATTS'' -> 'matt'."""
    name = (raw or "").strip().lower()
    name = name.replace("’", "'").replace("`", "'")  # curly/backtick apostrophes
    name = re.sub(r"\s+", " ", name)
    name = re.sub(r"'s?$", "", name)                       # possessive: matt's / matts'
    return NAME_ALIASES.get(name, name)


def find_records(df: pd.DataFrame, raw_name: Text) -> List[Dict[Text, Any]]:
    """Rows of resume.csv for the person the visitor named, tolerating case,
    apostrophes, a possessive 's' without apostrophe ('matts') and aliases."""
    key = normalize_name(raw_name)
    names = df["name"].str.lower()
    rows = df[names == key]
    if rows.empty and key.endswith("s"):
        rows = df[names == NAME_ALIASES.get(key[:-1], key[:-1])]
    return rows.dropna().to_dict("records")

class ActionGetContactInfo(Action):

    def name(self) -> Text:
        return "action_get_contact_info"

    def run(self, dispatcher: CollectingDispatcher, tracker: Tracker, domain: Dict[Text, Any]) -> List[Dict[Text, Any]]:
        df = pd.read_csv('resume.csv')
        name = next(tracker.get_latest_entity_values("name"), None)

        if name:
            contact_info = find_records(df, name)
            if contact_info:
                detail = contact_info[0]
                name = detail['name']
                latest_intent = tracker.latest_message['intent'].get('name')

                # Phone and email are not shared; visitors are sent to LinkedIn.
                if latest_intent in ("ask_phone", "ask_email"):
                    message = f"The best way to reach {name} is on LinkedIn: {detail['linkedin']}"
                else:
                    message = f"I don't have contact information for {name}."
            else:
                message = f"I don't have contact information for {name}."
        else:
            message = "I didn't catch the name. Could you please repeat it?"

        dispatcher.utter_message(text=message)
        return []

class ActionGetPersonalDetails(Action):

    def name(self) -> Text:
        return "action_get_personal_details"

    def run(self, dispatcher: CollectingDispatcher, tracker: Tracker, domain: Dict[Text, Any]) -> List[Dict[Text, Any]]:
        df = pd.read_csv('resume.csv')
        name = next(tracker.get_latest_entity_values("name"), None)

        if name:
            personal_details = find_records(df, name)
            if personal_details:
                detail = personal_details[0]
                name = detail['name']
                latest_intent = tracker.latest_message['intent'].get('name')

                if latest_intent == "ask_birth_date":
                    message = f"{detail['birth_date']}"
                elif latest_intent == "ask_summary":
                    message = f"{detail['summary']}"
                elif latest_intent == "ask_hobbies":
                    message = f"{detail['hobbies']}"
                else:
                    message = f"Birth Date: {detail['birth_date']}, Summary: {detail['summary']}, Hobbies: {detail['hobbies']}"
            else:
                message = f"I don't have personal details for {name}."
        else:
            message = "I didn't catch the name. Could you please repeat it?"

        dispatcher.utter_message(text=message)
        return []
        
class ActionGetJobDetails(Action):

    def name(self) -> Text:
        return "action_get_job_details"

    def run(self, dispatcher: CollectingDispatcher, tracker: Tracker, domain: Dict[Text, Any]) -> List[Dict[Text, Any]]:
        df = pd.read_csv('resume.csv')
        name = next(tracker.get_latest_entity_values("name"), None)
        
        if name:
            job_details = find_records(df, name)
            if job_details:
                detail = job_details[0]
                name = detail['name']
                latest_intent = tracker.latest_message['intent'].get('name')

                if latest_intent == "ask_company":
                    message = f"{name} works at {detail['company']}."
                elif latest_intent == "ask_job_title":
                    message = f"{name}'s job title is {detail['job_title']}."
                elif latest_intent == "ask_skills":
                    message = f"{name}'s skills are {detail['skills']}."
                elif latest_intent == "ask_projects":
                    message = f"{name}'s current projects are a {detail['projects']}."
                else:
                    message = f"Company: {detail['company']}, Job Title: {detail['job_title']}, Skills: {detail['skills']}, Projects: {detail['projects']}"
            else:
                message = f"I don't have job details for {name}."
        else:
            message = "I didn't catch the name. Could you please repeat it?"

        dispatcher.utter_message(text=message)
        return []

class ActionGetEducationDetails(Action):

    def name(self) -> Text:
        return "action_get_education_details"

    def run(self, dispatcher: CollectingDispatcher, tracker: Tracker, domain: Dict[Text, Any]) -> List[Dict[Text, Any]]:
        df = pd.read_csv('resume.csv')
        name = next(tracker.get_latest_entity_values("name"), None)

        if name:
            education_details = find_records(df, name)
            if education_details:
                detail = education_details[0]
                name = detail['name']
                latest_intent = tracker.latest_message['intent'].get('name')

                if latest_intent == "ask_college":
                    message = f"{name} went to {detail['college']}."
                elif latest_intent == "ask_degree":
                    message = f"{name} earned a {detail['degree']}."
                elif latest_intent == "ask_major":
                    message = f"{name} majored in {detail['major']}."
                elif latest_intent == "ask_certifications":
                    message = f"{name} earned certifications in {detail['certifications']}."
                else:
                    message = f"College: {detail['college']}, Degree: {detail['degree']}, Major: {detail['major']}, Certifications: {detail['certifications']}"
            else:
                message = f"I don't have education details for {name}."
        else:
            message = "I didn't catch the name. Could you please repeat it?"

        dispatcher.utter_message(text=message)
        return []