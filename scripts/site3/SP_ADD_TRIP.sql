CREATE OR REPLACE PROCEDURE SP_ADD_TRIP (
    p_trip_id IN NUMBER, p_duration IN NUMBER,
    p_start_station_id IN NUMBER, p_end_station_id IN NUMBER,
    p_bike_id IN NUMBER, p_sub_type IN VARCHAR2
) AS
    v_start_name STATION_3.station_name%TYPE;
    v_end_name STATION_3.station_name%TYPE;
    v_exists NUMBER;
    v_started TIMESTAMP := LOCALTIMESTAMP;
BEGIN
    SAVEPOINT site3_add_trip;
    BEGIN
        SELECT station_name INTO v_start_name
        FROM STATION_3 WHERE station_id = p_start_station_id;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RAISE_APPLICATION_ERROR(-20001, 'Tram xuat phat khong thuoc Site 3.');
    END;
    SELECT COUNT(*) INTO v_exists FROM STATION_CATALOG WHERE station_id = p_end_station_id;
    IF v_exists = 0 THEN
        RAISE_APPLICATION_ERROR(-20004, 'Tram ket thuc khong co trong catalog.');
    END IF;
    SELECT MAX(station_name) INTO v_end_name FROM STATION_3 WHERE station_id = p_end_station_id;
    INSERT INTO TRIP_3A (trip_id, duration, start_date, start_station_id, start_station_name,
                         end_date, end_station_id, end_station_name)
    VALUES (p_trip_id, p_duration, v_started, p_start_station_id, v_start_name,
            v_started + NUMTODSINTERVAL(p_duration, 'SECOND'), p_end_station_id, v_end_name);
    INSERT INTO TRIP_3B (trip_id, bike_id, subscription_type)
    VALUES (p_trip_id, p_bike_id, p_sub_type);
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK TO site3_add_trip;
        RAISE;
END;
/
SHOW ERRORS PROCEDURE SP_ADD_TRIP
