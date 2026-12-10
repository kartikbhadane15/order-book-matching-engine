cmake_minimum_required(VERSION 3.20)
project(order_book_matching_engine VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(OBME_SANITIZER "OFF" CACHE STRING "Sanitizer mode: OFF, ASAN, or TSAN")
if(OBME_SANITIZER STREQUAL "ASAN")
    add_compile_options(-fsanitize=address -fno-omit-frame-pointer -g)
    add_link_options(-fsanitize=address)
elseif(OBME_SANITIZER STREQUAL "TSAN")
    add_compile_options(-fsanitize=thread -fno-omit-frame-pointer -g)
    add_link_options(-fsanitize=thread)
endif()

enable_testing()

add_subdirectory(engine)
